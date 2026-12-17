import { Button, Card, IconButton, SparklesIcon } from '@k8ordo/ui';
import { ArrowRight, Check, X } from 'lucide-react';

import { STAGES } from '../engine/assist';
import type { Stage } from '../engine/assist';
import { STAGE_GUIDES } from './stage-guides';

import styles from './guide-card.module.css';

type GuideCardProps = {
  stage: Stage;
  onAssist: () => void;
  onNext: () => void;
  onEnd: () => void;
};

export function GuideCard({ stage, onAssist, onNext, onEnd }: GuideCardProps) {
  const index = STAGES.indexOf(stage);
  const last = index === STAGES.length - 1;
  return (
    <Card>
      <div className={styles.body}>
        <div className={styles.header}>
          <p className={styles.heading}>
            <span className={styles.count}>
              {index + 1} / {STAGES.length}
            </span>
            <span className={styles.label}>{STAGE_GUIDES[stage].label}</span>
          </p>
          <IconButton
            color="transparent"
            label="段階で描くのをやめる"
            size="sm"
            onClick={onEnd}
          >
            <X aria-hidden size={16} />
          </IconButton>
        </div>
        <p className={styles.hint}>{STAGE_GUIDES[stage].hint}</p>
        <div className={styles.actions}>
          <Button
            color="secondary"
            size="sm"
            startIcon={<SparklesIcon size="sm" />}
            variant="outline"
            onClick={onAssist}
          >
            おてつだい
          </Button>
          <Button
            color="primary"
            endIcon={
              last ? (
                <Check aria-hidden size={16} />
              ) : (
                <ArrowRight aria-hidden size={16} />
              )
            }
            size="sm"
            onClick={onNext}
          >
            {last ? 'できあがり' : 'つぎへ'}
          </Button>
        </div>
      </div>
    </Card>
  );
}
