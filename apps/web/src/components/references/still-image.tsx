import { cn } from "cn";

/** A capture that is a screenshot, where a recording would play. */
export const StillImage = ({
  className,
  label,
  onAspect,
  src,
}: {
  className?: string;
  label: string;
  /** Told the picture's width over its height, once that is known. */
  onAspect: (aspect: number) => void;
  src: string;
}) => (
  <img
    src={src}
    alt={label}
    onLoad={({ currentTarget: { naturalHeight, naturalWidth } }) => {
      if (naturalHeight > 0) {
        onAspect(naturalWidth / naturalHeight);
      }
    }}
    className={cn("rounded-[inherit] object-cover", className)}
  />
);
