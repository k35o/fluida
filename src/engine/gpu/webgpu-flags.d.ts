// TypeScript の DOM の型は WebGPU のインターフェースを持つが、
// 実行時にあるフラグ定数の名前空間を宣言していないため、使うものだけ足す

declare const GPUBufferUsage: {
  readonly MAP_READ: 0x00_01;
  readonly COPY_DST: 0x00_08;
  readonly VERTEX: 0x00_20;
  readonly UNIFORM: 0x00_40;
};

declare const GPUTextureUsage: {
  readonly COPY_SRC: 0x01;
  readonly COPY_DST: 0x02;
  readonly TEXTURE_BINDING: 0x04;
  readonly RENDER_ATTACHMENT: 0x10;
};

declare const GPUShaderStage: {
  readonly VERTEX: 0x1;
  readonly FRAGMENT: 0x2;
};

declare const GPUMapMode: {
  readonly READ: 0x00_01;
};
