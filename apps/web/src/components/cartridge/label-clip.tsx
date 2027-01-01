import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

const CLIP_HIDDEN = { filter: "blur(12px)", opacity: 0, scale: 1.08 };

const CLIP_SHOWN = { filter: "blur(0px)", opacity: 1, scale: 1 };

/** A silent loop that comes into focus over a cartridge's label once it plays. Mount it in an `AnimatePresence` to have it blur out again. */
export const LabelClip = ({ src }: { src: string }) => {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = ref.current;
    video?.setAttribute("src", src);

    return () => {
      // WARNING: unmounting alone leaves a half-loaded clip downloading; only taking its source away stops it.
      video?.removeAttribute("src");
      video?.load();
    };
  }, [src]);

  return (
    <motion.video
      ref={ref}
      autoPlay
      loop
      muted
      playsInline
      aria-hidden
      onPlaying={() => {
        setPlaying(true);
      }}
      initial={CLIP_HIDDEN}
      animate={playing ? CLIP_SHOWN : CLIP_HIDDEN}
      exit={{ ...CLIP_HIDDEN, transition: { duration: 0.25, ease: "easeOut" } }}
      transition={{ delay: 0.08, duration: 0.45, ease: [0.32, 0.72, 0, 1] }}
      className="absolute inset-0 size-full object-cover"
    />
  );
};
