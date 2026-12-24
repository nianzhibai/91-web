import { Selector, type SelectorOptionType, type SelectorProps } from "@astryxdesign/core/Selector";

// Explicit placement keeps the selected option from covering the trigger.
export function AdminSelector<T extends SelectorOptionType>(props: SelectorProps<T>) {
  return <Selector placement="below" {...props} />;
}
