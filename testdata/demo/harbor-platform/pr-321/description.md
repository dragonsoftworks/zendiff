> **Draft**: do not merge before the design-system release on Thursday.

## Summary

Moves the whole dashboard from `NgModule`s to standalone components and signal-based inputs. No behaviour change is intended; every file in this PR is a mechanical migration done with the Angular schematic and then cleaned up by hand.

### What changes in a component

| Before                                   | After                                         |
|------------------------------------------|-----------------------------------------------|
| `@Input() items`                         | `items = input<readonly string[]>([])`        |
| `@Input()` + `@Output() xChange`         | `model<T>()`                                  |
| constructor injection                    | `inject()`                                    |
| manual `Subscription` + `ngOnDestroy`   | `takeUntilDestroyed(this.destroyRef)`         |
| default change detection                 | `ChangeDetectionStrategy.OnPush`              |

### Example

```ts
@Component({
  selector: 'hb-user-list',
  standalone: true,
  templateUrl: './user-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserListComponent {
  readonly items = input<readonly string[]>([]);
  readonly selectedId = model<string | null>(null);
}
```

## Review tips

- Look at the first three components in full; the other 55 are the same shape.
- `app.routes.ts` replaces `AppRoutingModule`; routes are now lazy.
- The three `*.module.ts` files are deleted, nothing imports them any more (`rg "UserListModule"` is empty).

## Still to do

- [ ] templates: `*ngFor` to `@for`
- [ ] unit tests for `model()` two-way binding
- [ ] visual regression run
