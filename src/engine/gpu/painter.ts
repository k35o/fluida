import type { RGB } from '../color';
import { LONG_EDGE_PIXELS, shapeExtent } from '../shape';
import type { Extent, Shape } from '../shape';
import type { Point, Tool } from '../stroke';
import { SEGMENT_FLOATS } from '../stroke-trace';
import { DISPLAY_SHADER, STROKE_SHADER } from './shaders';

export type StrokeParams = {
  tool: Tool;
  radius: number;
  seed: number;
  color: RGB;
  light: RGB;
  origin: Point;
  perp: Point;
  reach: number;
};

const PAINT_FORMAT = 'rgba16float';
const MASK_FORMAT = 'r16float';
const DEPTH_FORMAT = 'depth16unorm';
const EXPORT_FORMAT = 'rgba8unorm';
const STROKE_UNIFORM_BYTES = 96;
const DISPLAY_UNIFORM_BYTES = 32;
const SEGMENT_BYTES = SEGMENT_FLOATS * 4;

const MAX_BLEND: GPUBlendState = {
  color: { operation: 'max', srcFactor: 'one', dstFactor: 'one' },
  alpha: { operation: 'max', srcFactor: 'one', dstFactor: 'one' },
};

const SEGMENT_BUFFERS: GPUVertexBufferLayout[] = [
  {
    arrayStride: SEGMENT_BYTES,
    stepMode: 'instance',
    attributes: [
      { shaderLocation: 0, offset: 0, format: 'float32x4' },
      { shaderLocation: 1, offset: 16, format: 'float32' },
    ],
  },
];

type Surface = {
  shape: Shape;
  extent: Extent;
  /** 長い辺のピクセル数 */
  scale: number;
  width: number;
  height: number;
  paint: GPUTexture;
  snap: GPUTexture;
  mask: GPUTexture;
  depth: GPUTexture;
  strokeGroup: GPUBindGroup;
  maskGroup: GPUBindGroup;
  displayGroup: GPUBindGroup;
};

export class Painter {
  static async create(
    canvas: HTMLCanvasElement,
    shape: Shape,
  ): Promise<Painter | null> {
    if (!('gpu' in navigator)) return null;
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return null;
    const device = await adapter.requestDevice();
    const context = canvas.getContext('webgpu');
    if (!(context instanceof GPUCanvasContext)) {
      device.destroy();
      return null;
    }
    return new Painter(device, context, shape);
  }

  private readonly device: GPUDevice;
  private readonly context: GPUCanvasContext;
  private readonly canvasFormat: GPUTextureFormat;

  private readonly strokeUniforms: GPUBuffer;
  private readonly displayUniforms: GPUBuffer;
  private segmentBuffer: GPUBuffer;
  private segmentCapacity = 1024;

  private readonly sampler: GPUSampler;
  private readonly strokeLayout: GPUBindGroupLayout;
  private readonly maskLayout: GPUBindGroupLayout;
  private readonly displayGroupLayout: GPUBindGroupLayout;
  private surface: Surface;

  private readonly maskPipelines: Record<
    'place' | 'scratch',
    GPURenderPipeline
  >;
  private readonly compositePipelines: Record<
    'place' | 'scratch',
    GPURenderPipeline
  >;
  private readonly knifePipeline: GPURenderPipeline;
  private readonly displayPipelines = new Map<
    GPUTextureFormat,
    GPURenderPipeline
  >();
  private readonly displayLayout: GPUPipelineLayout;
  private readonly displayModule: GPUShaderModule;

  private paper: RGB = { r: 1, g: 1, b: 1 };
  private stroke: { tool: Tool; radius: number } | null = null;

  private constructor(
    device: GPUDevice,
    context: GPUCanvasContext,
    shape: Shape,
  ) {
    this.device = device;
    this.context = context;
    this.canvasFormat = navigator.gpu.getPreferredCanvasFormat();
    context.configure({
      device,
      format: this.canvasFormat,
      alphaMode: 'opaque',
    });

    this.strokeUniforms = device.createBuffer({
      size: STROKE_UNIFORM_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.displayUniforms = device.createBuffer({
      size: DISPLAY_UNIFORM_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.segmentBuffer = this.createSegmentBuffer(this.segmentCapacity);

    this.sampler = device.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
    });

    this.strokeLayout = device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'uniform' },
        },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
      ],
    });
    this.maskLayout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      ],
    });
    this.displayGroupLayout = device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.FRAGMENT,
          buffer: { type: 'uniform' },
        },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
      ],
    });

    const strokeModule = device.createShaderModule({ code: STROKE_SHADER });
    const segmentLayout = device.createPipelineLayout({
      bindGroupLayouts: [this.strokeLayout],
    });
    const compositeLayout = device.createPipelineLayout({
      bindGroupLayouts: [this.strokeLayout, this.maskLayout],
    });

    const maskPipeline = (entryPoint: string) =>
      device.createRenderPipeline({
        layout: segmentLayout,
        vertex: {
          module: strokeModule,
          entryPoint: 'vs_segment',
          buffers: SEGMENT_BUFFERS,
        },
        fragment: {
          module: strokeModule,
          entryPoint,
          targets: [{ format: MASK_FORMAT, blend: MAX_BLEND }],
        },
      });
    const compositePipeline = (entryPoint: string) =>
      device.createRenderPipeline({
        layout: compositeLayout,
        vertex: { module: strokeModule, entryPoint: 'vs_full' },
        fragment: {
          module: strokeModule,
          entryPoint,
          targets: [{ format: PAINT_FORMAT }],
        },
      });

    this.maskPipelines = {
      place: maskPipeline('fs_mask_place'),
      scratch: maskPipeline('fs_mask_scratch'),
    };
    this.compositePipelines = {
      place: compositePipeline('fs_composite_place'),
      scratch: compositePipeline('fs_composite_scratch'),
    };
    this.knifePipeline = device.createRenderPipeline({
      layout: segmentLayout,
      vertex: {
        module: strokeModule,
        entryPoint: 'vs_segment',
        buffers: SEGMENT_BUFFERS,
      },
      fragment: {
        module: strokeModule,
        entryPoint: 'fs_knife',
        targets: [{ format: PAINT_FORMAT }],
      },
      depthStencil: {
        format: DEPTH_FORMAT,
        depthWriteEnabled: true,
        depthCompare: 'less-equal',
      },
    });

    this.displayModule = device.createShaderModule({ code: DISPLAY_SHADER });
    this.displayLayout = device.createPipelineLayout({
      bindGroupLayouts: [this.displayGroupLayout],
    });

    this.surface = this.createSurface(shape, LONG_EDGE_PIXELS);
    this.clear();
  }

  /** 絵の形を変える。いまの絵は消える */
  setShape(shape: Shape): void {
    const previous = this.surface;
    this.surface = this.createSurface(shape, LONG_EDGE_PIXELS);
    destroySurface(previous);
    this.clear();
  }

  /**
   * 長い辺が scale ピクセルの、まっさらな面に描き替えて work を走らせる。
   * 終わるといまの面に戻り、いまの絵はそのまま残る。
   */
  async withSurface<T>(scale: number, work: () => Promise<T>): Promise<T> {
    const main = this.surface;
    this.device.pushErrorScope('out-of-memory');
    const surface = this.createSurface(main.shape, scale);
    if (await this.device.popErrorScope()) {
      destroySurface(surface);
      throw new Error('書き出し用の面を作るメモリが足りない');
    }
    this.surface = surface;
    try {
      this.clear();
      return await work();
    } finally {
      destroySurface(surface);
      this.surface = main;
    }
  }

  setPaper(paper: RGB): void {
    this.paper = paper;
  }

  clear(): void {
    const encoder = this.device.createCommandEncoder();
    encoder
      .beginRenderPass({
        colorAttachments: [
          {
            view: this.surface.paint.createView(),
            loadOp: 'clear',
            storeOp: 'store',
            clearValue: [0, 0, 0, 0],
          },
        ],
      })
      .end();
    this.device.queue.submit([encoder.finish()]);
  }

  beginStroke(params: StrokeParams): void {
    const { surface } = this;
    const data = new ArrayBuffer(STROKE_UNIFORM_BYTES);
    const floats = new Float32Array(data);
    floats.set([params.color.r, params.color.g, params.color.b, 1], 0);
    floats.set([params.light.r, params.light.g, params.light.b, 1], 4);
    floats.set([this.paper.r, this.paper.g, this.paper.b, 1], 8);
    floats.set(
      [params.origin.x, params.origin.y, params.perp.x, params.perp.y],
      12,
    );
    floats.set([params.radius, params.reach, 1 / surface.scale], 16);
    new Uint32Array(data, 76, 1)[0] = params.seed;
    floats.set([surface.extent.width, surface.extent.height], 20);
    this.device.queue.writeBuffer(this.strokeUniforms, 0, data);
    this.stroke = { tool: params.tool, radius: params.radius };

    const encoder = this.device.createCommandEncoder();
    encoder.copyTextureToTexture(
      { texture: surface.paint },
      { texture: surface.snap },
      [surface.width, surface.height],
    );
    encoder
      .beginRenderPass({
        colorAttachments: [
          {
            view: surface.mask.createView(),
            loadOp: 'clear',
            storeOp: 'store',
            clearValue: [0, 0, 0, 0],
          },
        ],
        depthStencilAttachment: {
          view: surface.depth.createView(),
          depthLoadOp: 'clear',
          depthStoreOp: 'store',
          depthClearValue: 1,
        },
      })
      .end();
    this.device.queue.submit([encoder.finish()]);
  }

  /** beginStroke で始めたひと筆に、区間を描き足す */
  drawSegments(segments: Float32Array, count: number): void {
    const { stroke, surface } = this;
    if (!stroke || count === 0) return;
    this.ensureSegmentCapacity(count);
    this.device.queue.writeBuffer(
      this.segmentBuffer,
      0,
      segments,
      0,
      count * SEGMENT_FLOATS,
    );

    const encoder = this.device.createCommandEncoder();
    if (stroke.tool === 'knife') {
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: surface.paint.createView(),
            loadOp: 'load',
            storeOp: 'store',
          },
        ],
        depthStencilAttachment: {
          view: surface.depth.createView(),
          depthLoadOp: 'load',
          depthStoreOp: 'store',
        },
      });
      pass.setPipeline(this.knifePipeline);
      pass.setBindGroup(0, surface.strokeGroup);
      pass.setVertexBuffer(0, this.segmentBuffer);
      pass.draw(6, count);
      pass.end();
    } else {
      const maskPass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: surface.mask.createView(),
            loadOp: 'load',
            storeOp: 'store',
          },
        ],
      });
      maskPass.setPipeline(this.maskPipelines[stroke.tool]);
      maskPass.setBindGroup(0, surface.strokeGroup);
      maskPass.setVertexBuffer(0, this.segmentBuffer);
      maskPass.draw(6, count);
      maskPass.end();

      const scissor = scissorFor(
        segments,
        count,
        stroke.radius * 1.3 + 4 / surface.scale,
        surface,
      );
      if (scissor) {
        const compositePass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: surface.paint.createView(),
              loadOp: 'load',
              storeOp: 'store',
            },
          ],
        });
        compositePass.setPipeline(this.compositePipelines[stroke.tool]);
        compositePass.setBindGroup(0, surface.strokeGroup);
        compositePass.setBindGroup(1, surface.maskGroup);
        compositePass.setScissorRect(
          scissor.x,
          scissor.y,
          scissor.width,
          scissor.height,
        );
        compositePass.draw(3);
        compositePass.end();
      }
    }
    this.device.queue.submit([encoder.finish()]);
  }

  present(width: number, height: number): void {
    if (width === 0 || height === 0) return;
    this.renderDisplay(
      this.context.getCurrentTexture(),
      this.canvasFormat,
      width,
      height,
    );
  }

  /** 長い辺を longEdge ピクセルにした PNG */
  async exportPng(longEdge: number): Promise<Blob> {
    const { extent } = this.surface;
    return encodePng(
      await this.capture(
        Math.round(longEdge * extent.width),
        Math.round(longEdge * extent.height),
      ),
    );
  }

  /** いまの絵を width × height ピクセルで読み出す */
  async capture(width: number, height: number): Promise<ImageData> {
    const target = this.device.createTexture({
      size: [width, height],
      format: EXPORT_FORMAT,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });
    this.renderDisplay(target, EXPORT_FORMAT, width, height);

    const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
    const buffer = this.device.createBuffer({
      size: bytesPerRow * height,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = this.device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture: target }, { buffer, bytesPerRow }, [
      width,
      height,
    ]);
    this.device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);

    const rows = new Uint8Array(buffer.getMappedRange());
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      pixels.set(
        rows.subarray(y * bytesPerRow, y * bytesPerRow + width * 4),
        y * width * 4,
      );
    }
    buffer.unmap();
    buffer.destroy();
    target.destroy();
    return new ImageData(pixels, width, height);
  }

  destroy(): void {
    this.device.destroy();
  }

  private createSurface(shape: Shape, scale: number): Surface {
    const { device } = this;
    const extent = shapeExtent(shape);
    const width = Math.round(extent.width * scale);
    const height = Math.round(extent.height * scale);
    const size = [width, height];
    const paint = device.createTexture({
      size,
      format: PAINT_FORMAT,
      usage:
        GPUTextureUsage.RENDER_ATTACHMENT |
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_SRC,
    });
    const snap = device.createTexture({
      size,
      format: PAINT_FORMAT,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    const mask = device.createTexture({
      size,
      format: MASK_FORMAT,
      usage:
        GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    const depth = device.createTexture({
      size,
      format: DEPTH_FORMAT,
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
    return {
      shape,
      extent,
      scale,
      width,
      height,
      paint,
      snap,
      mask,
      depth,
      strokeGroup: device.createBindGroup({
        layout: this.strokeLayout,
        entries: [
          { binding: 0, resource: { buffer: this.strokeUniforms } },
          { binding: 1, resource: snap.createView() },
          { binding: 2, resource: this.sampler },
        ],
      }),
      maskGroup: device.createBindGroup({
        layout: this.maskLayout,
        entries: [{ binding: 0, resource: mask.createView() }],
      }),
      displayGroup: device.createBindGroup({
        layout: this.displayGroupLayout,
        entries: [
          { binding: 0, resource: { buffer: this.displayUniforms } },
          { binding: 1, resource: paint.createView() },
          { binding: 2, resource: this.sampler },
        ],
      }),
    };
  }

  private renderDisplay(
    target: GPUTexture,
    format: GPUTextureFormat,
    width: number,
    height: number,
  ): void {
    const { extent } = this.surface;
    const data = new Float32Array(DISPLAY_UNIFORM_BYTES / 4);
    data.set([
      this.paper.r,
      this.paper.g,
      this.paper.b,
      1,
      width,
      height,
      extent.width,
      extent.height,
    ]);
    this.device.queue.writeBuffer(this.displayUniforms, 0, data);

    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        { view: target.createView(), loadOp: 'clear', storeOp: 'store' },
      ],
    });
    pass.setPipeline(this.displayPipeline(format));
    pass.setBindGroup(0, this.surface.displayGroup);
    pass.draw(3);
    pass.end();
    this.device.queue.submit([encoder.finish()]);
  }

  private displayPipeline(format: GPUTextureFormat): GPURenderPipeline {
    const cached = this.displayPipelines.get(format);
    if (cached) return cached;
    const pipeline = this.device.createRenderPipeline({
      layout: this.displayLayout,
      vertex: { module: this.displayModule, entryPoint: 'vs_full' },
      fragment: {
        module: this.displayModule,
        entryPoint: 'fs_display',
        targets: [{ format }],
      },
    });
    this.displayPipelines.set(format, pipeline);
    return pipeline;
  }

  private ensureSegmentCapacity(count: number): void {
    if (count <= this.segmentCapacity) return;
    while (this.segmentCapacity < count) this.segmentCapacity *= 2;
    this.segmentBuffer.destroy();
    this.segmentBuffer = this.createSegmentBuffer(this.segmentCapacity);
  }

  private createSegmentBuffer(capacity: number): GPUBuffer {
    return this.device.createBuffer({
      size: capacity * SEGMENT_BYTES,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
  }
}

function scissorFor(
  segments: Float32Array,
  count: number,
  margin: number,
  bounds: { width: number; height: number; scale: number },
): { x: number; y: number; width: number; height: number } | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < count; i++) {
    const offset = i * SEGMENT_FLOATS;
    for (const k of [0, 2]) {
      const x = segments[offset + k] ?? 0;
      const y = segments[offset + k + 1] ?? 0;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  const toPixel = (value: number, limit: number) =>
    Math.min(limit, Math.max(0, value * bounds.scale));
  const x = Math.floor(toPixel(minX - margin, bounds.width));
  const y = Math.floor(toPixel(minY - margin, bounds.height));
  const width = Math.ceil(toPixel(maxX + margin, bounds.width)) - x;
  const height = Math.ceil(toPixel(maxY + margin, bounds.height)) - y;
  if (width <= 0 || height <= 0) return null;
  return { x, y, width, height };
}

function destroySurface(surface: Surface): void {
  for (const texture of [
    surface.paint,
    surface.snap,
    surface.mask,
    surface.depth,
  ]) {
    texture.destroy();
  }
}

function encodePng(image: ImageData): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  if (!context) {
    return Promise.reject(new Error('Canvas 2D が使えません'));
  }
  context.putImageData(image, 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('PNG の生成に失敗しました'));
      }
    }, 'image/png');
  });
}
