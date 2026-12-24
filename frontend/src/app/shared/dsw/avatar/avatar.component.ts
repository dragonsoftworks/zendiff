// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-217-g6edcfa6a; rerun bin/preset.
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";

/** The avatar sizes: 20, 24 (the default) and 32px. */
export enum DswAvatarSize {
  Xs = "xs",
  Sm = "sm",
  Md = "md",
}

/**
 * What can stand for a word, as the reader sees it, never half a character: a letter or digit with its accents, a flag,
 * or an emoji with what joins it.
 */
const MARK =
  /\p{Regional_Indicator}{2}|[\p{L}\p{N}]\p{M}*|\p{Extended_Pictographic}(?:[\p{M}\p{Emoji_Modifier}]|\u200d\p{Extended_Pictographic})*/u;

/** The initials of the first and last word that have one. */
function initialsOf(name: string): string {
  const marks = name
    .normalize()
    .split(/\s+/u)
    .map((word) => MARK.exec(word)?.[0] ?? "")
    .filter(Boolean);
  const last = marks.length > 1 ? (marks.at(-1) ?? "") : "";
  return `${marks[0] ?? ""}${last}`.toLocaleUpperCase();
}

/**
 * The initials of a person or thing in a small square. It is decoration beside the name, hidden from screen readers;
 * where it stands alone, `label` names it.
 *
 *     <dsw-avatar [name]="author.name" />
 *     <dsw-avatar size="md" [name]="author.name" [label]="author.name" />
 */
@Component({
  selector: "dsw-avatar",
  template: `{{ initials() }}`,
  styleUrl: "./avatar.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "dsw-avatar",
    "[class.dsw-avatar-xs]": "size() === 'xs'",
    "[class.dsw-avatar-md]": "size() === 'md'",
    "[attr.role]": "label() ? 'img' : null",
    "[attr.aria-label]": "label() || null",
    "[attr.aria-hidden]": "label() ? null : 'true'",
  },
})
export class AvatarComponent {
  /** The name the initials come from. */
  readonly name = input.required<string>();
  /** `xs`, `sm` (default) or `md`. */
  readonly size = input<`${DswAvatarSize}`>(DswAvatarSize.Sm);
  /** The accessible name of an avatar with no name beside it. */
  readonly label = input("");
  protected readonly initials = computed(() => initialsOf(this.name()));
}
