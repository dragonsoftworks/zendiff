// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { computed, Directive, input } from "@angular/core";

/** The aspect ratio of a media frame. */
export enum DswMediaRatio {
  Square = "1",
  Standard = "4:3",
  Wide = "16:9",
}

/** How the picture fills its frame: `cover` crops, `contain` letterboxes. */
export enum DswMediaFit {
  Cover = "cover",
  Contain = "contain",
}

/**
 * A picture frame of a fixed ratio, on an `img`, `video` or a wrapper: the same shape before and after the picture loads.
 * `size` names a width token (`--app-thumb-size`); unset, the frame fills its container.
 *
 *     <img dswMedia ratio="1" size="--app-thumb-size" src="…" alt="…" />
 *     <img dswMedia ratio="16:9" fit="contain" src="…" alt="…" />
 */
@Directive({
  selector: "[dswMedia]",
  host: {
    class: "dsw-media",
    "[style.--_media-ratio]": "ratioValue()",
    "[class.dsw-media-contain]": "fit() === 'contain'",
    "[style.--_media-size]": "sizeVar()",
  },
})
export class MediaDirective {
  /** The aspect ratio: `1`, `4:3` or `16:9`; default `16:9`. */
  readonly ratio = input<`${DswMediaRatio}`>(DswMediaRatio.Wide);
  /** `cover` (default) crops to fill; `contain` shows the whole picture. */
  readonly fit = input<`${DswMediaFit}`>(DswMediaFit.Cover);
  /** A width token for the frame, such as `--app-thumb-size`; default none (fills the container). */
  readonly size = input<string | null>(null);

  protected readonly ratioValue = computed(() =>
    this.ratio().replace(":", " / "),
  );
  protected readonly sizeVar = computed(() => {
    const token = this.size();
    if (token === null) return null;
    return token.startsWith("var(") ? token : `var(${token})`;
  });
}
