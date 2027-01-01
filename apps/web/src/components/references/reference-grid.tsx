import { useEffect, useRef, useState } from "react";
import type { ListedReference } from "@repo/contract/references/references-schema";
import { Skeleton } from "@repo/ui/components/skeleton";
import { AnimatePresence, MotionConfig } from "motion/react";

import type { Place } from "#/components/references/reference-card.tsx";
import { ReferenceCard } from "#/components/references/reference-card.tsx";

const GAP = 12;

/** What a recording is taken for until its own shape is known. */
export const USUAL_ASPECT = 16 / 9;

const PLACEHOLDERS = Array.from({ length: 12 }, (_, i) => `placeholder-${i}`);

const COLUMNS = [
  { count: 6, from: 1680 },
  { count: 5, from: 1440 },
  { count: 4, from: 940 },
  { count: 3, from: 700 },
  { count: 2, from: 460 },
];

const columnsAt = (width: number) => COLUMNS.find(({ from }) => width >= from)?.count ?? 1;

const stackInShortestColumn = (aspects: number[], width: number) => {
  const count = columnsAt(width);
  const column = (width - GAP * (count - 1)) / count;
  const feet = Array.from({ length: count }, () => 0);

  const places = aspects.map((aspect) => {
    const top = Math.min(...feet);
    const at = feet.indexOf(top);
    const height = column / aspect;
    feet[at] = top + height + GAP;

    return { height, left: at * (column + GAP), top, width: column } satisfies Place;
  });

  return { height: Math.max(0, Math.max(...feet) - GAP), places };
};

const useWidth = () => {
  const ref = useRef<HTMLUListElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setWidth(entry?.contentRect.width ?? 0);
    });

    if (ref.current) {
      observer.observe(ref.current);
    }

    return () => {
      observer.disconnect();
    };
  }, []);

  return { ref, width };
};

interface ReferenceGridProps {
  aspects: ReadonlyMap<string, number>;
  /** The reference whose recording is out on the stage. */
  lifted: string | undefined;
  onAspect: (id: string, aspect: number) => void;
  paused: boolean;
  /** Undefined while they load. */
  references: ListedReference[] | undefined;
}

/**
 * The library as columns of recordings, each kept at its own shape. When a
 * search changes the list, the ones that stay slide to their new place while the
 * rest fade where they are, so keep it mounted when nothing matches.
 */
export const ReferenceGrid = ({
  aspects,
  lifted,
  onAspect,
  paused,
  references,
}: ReferenceGridProps) => {
  const { ref, width } = useWidth();

  const { height, places } = stackInShortestColumn(
    references?.map(({ id }) => aspects.get(id) ?? USUAL_ASPECT) ??
      PLACEHOLDERS.map(() => USUAL_ASPECT),
    width,
  );

  return (
    <ul ref={ref} aria-busy={references === undefined} style={{ height }} className="relative">
      {width > 0 &&
        references === undefined &&
        places.map((place, i) => (
          <li key={PLACEHOLDERS[i]} aria-hidden style={place} className="absolute">
            <Skeleton className="size-full rounded-lg" />
          </li>
        ))}
      {width > 0 && references !== undefined && (
        <MotionConfig reducedMotion="user">
          <AnimatePresence initial={false}>
            {references.map((reference, i) => {
              const place = places[i];

              return (
                place && (
                  <ReferenceCard
                    key={reference.id}
                    reference={reference}
                    list={references}
                    place={place}
                    lifted={reference.id === lifted}
                    paused={paused}
                    onAspect={onAspect}
                  />
                )
              );
            })}
          </AnimatePresence>
        </MotionConfig>
      )}
    </ul>
  );
};
