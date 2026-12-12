import { useCallback, useState, type DragEvent, type PointerEvent } from 'react';
import type { DropPlace } from '../lib/reorder';

export interface DragIndicator {
  id: string;
  place: DropPlace;
}

export interface RowDragProps {
  draggable: boolean;
  onDragStart: (e: DragEvent<HTMLElement>) => void;
  onDragOver: (e: DragEvent<HTMLElement>) => void;
  onDrop: (e: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
}

export interface DragSort {
  draggingId: string | null;
  indicator: DragIndicator | null;
  rowProps: (id: string) => RowDragProps;
  /** Auf den Griff legen: erst ein Druck auf den Griff macht die Zeile ziehbar. */
  handleProps: (id: string) => { onPointerDown: (e: PointerEvent<HTMLElement>) => void };
}

/** Natives HTML5-Drag-&-Drop für sortierbare Listen mit Einfügemarke vor/hinter einer Zeile. */
export function useDragSort(onDrop: (draggedId: string, targetId: string, place: DropPlace) => void): DragSort {
  const [armedId, setArmedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [indicator, setIndicator] = useState<DragIndicator | null>(null);

  const reset = useCallback(() => {
    setArmedId(null);
    setDraggingId(null);
    setIndicator(null);
  }, []);

  const rowProps = useCallback(
    (id: string): RowDragProps => ({
      draggable: armedId === id,
      onDragStart: (e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', id);
        setDraggingId(id);
      },
      onDragOver: (e) => {
        if (!draggingId) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        const rect = e.currentTarget.getBoundingClientRect();
        const place: DropPlace = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
        setIndicator((prev) => (prev?.id === id && prev.place === place ? prev : { id, place }));
      },
      onDrop: (e) => {
        e.preventDefault();
        if (draggingId && indicator && draggingId !== indicator.id) onDrop(draggingId, indicator.id, indicator.place);
        reset();
      },
      onDragEnd: reset,
    }),
    [armedId, draggingId, indicator, onDrop, reset],
  );

  const handleProps = useCallback(
    (id: string) => ({
      onPointerDown: () => {
        setArmedId(id);
        const disarm = (): void => {
          window.removeEventListener('pointerup', disarm);
          setArmedId((cur) => (cur === id ? null : cur));
        };
        window.addEventListener('pointerup', disarm);
      },
    }),
    [],
  );

  return { draggingId, indicator, rowProps, handleProps };
}
