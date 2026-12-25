// The strip of scenery on top of the sheets behind More, with the thing that stood for that place on the page.
// Nothing in the previous design.
import { VIEW, type PlaceId } from './art';
import { useWorldId } from './look';
import { PlaceThing } from './Thing';
import '../../design/worlds/more.css';
import './more.worlds.css';
import './sheet.worlds.css';

export function SheetScene({ place }: { place?: PlaceId }) {
  const w = useWorldId();
  if (!w) return null;
  return (
    <div className="ws-scene" data-w={w} aria-hidden="true">
      <div className="ws-view" style={{ backgroundImage: 'url("' + VIEW[w] + '")' }} />
      {place && (
        <div className="ws-thing">
          <PlaceThing world={w} id={place} />
        </div>
      )}
    </div>
  );
}

/** An empty, offline or loading state with the place's own thing. Only used with the new look on. */
export function PlaceNote({
  place,
  title,
  text,
  children,
  id,
}: {
  place: PlaceId;
  title: string;
  text?: string;
  children?: React.ReactNode;
  id?: string;
}) {
  const w = useWorldId();
  if (!w) return null;
  return (
    <div className="ws-note" id={id} role="status">
      <div className="ws-note-art" aria-hidden="true">
        <PlaceThing world={w} id={place} />
      </div>
      <h3>{title}</h3>
      {text ? <p>{text}</p> : null}
      {children}
    </div>
  );
}
