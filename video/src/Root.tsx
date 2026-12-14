import "./fonts";
import { Composition } from "remotion";
import { Teaser, teaserFrames } from "./Teaser";
import { FPS } from "./timeline";
import { Tour, tourFrames } from "./Tour";

export function Root() {
  return (
    <>
      <Composition id="Tour" component={Tour} durationInFrames={tourFrames} fps={FPS} width={1920} height={1080} />
      <Composition id="Teaser" component={Teaser} durationInFrames={teaserFrames} fps={FPS} width={1920} height={1080} />
    </>
  );
}
