const ease = [0.22, 1, 0.36, 1] as const;

export const reveal = {
  initial: { opacity: 0, y: 26 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.6, ease },
};

export const stagger = (i: number) => ({
  ...reveal,
  transition: { duration: 0.55, ease, delay: Math.min(i % 9, 8) * 0.07 },
});

export const pageFade = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.35, ease },
};
