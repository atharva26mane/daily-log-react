import './skeleton.css';

/**
 * Shown for the moment a page's code is still loading (usually never: it loads right after the first screen).
 * Calm on purpose: soft blocks in the page's colours, no spinner and no motion.
 */
export function PageSkeleton() {
  return (
    <div className="page-skel" aria-busy="true" aria-label="Loading">
      {/* living worlds only: the page starts with its piece of sky, where the scenery band will be */}
      <div className="page-skel-sky" />
      <div className="page-skel-head" />
      <div className="page-skel-card" />
      <div className="page-skel-card" />
      <div className="page-skel-card short" />
    </div>
  );
}
