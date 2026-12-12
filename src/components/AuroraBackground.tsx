export function AuroraBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-[#FAF9F7]" />
      <div className="absolute inset-0 bg-grid opacity-60 [mask-image:radial-gradient(ellipse_at_top,#000_20%,transparent_75%)]" />

      <div className="animate-aurora absolute -top-40 -left-32 h-[34rem] w-[34rem] rounded-full bg-[#881337]/12 blur-3xl" />
      <div
        className="animate-aurora absolute -top-24 right-0 h-[28rem] w-[28rem] rounded-full bg-[#c6a15b]/16 blur-3xl"
        style={{ animationDelay: '-8s' }}
      />
      <div
        className="animate-aurora absolute bottom-0 left-1/3 h-[30rem] w-[30rem] rounded-full bg-[#9f1239]/10 blur-3xl"
        style={{ animationDelay: '-16s' }}
      />

      <div className="grain absolute inset-0 opacity-[0.035] mix-blend-multiply" />
    </div>
  );
}
