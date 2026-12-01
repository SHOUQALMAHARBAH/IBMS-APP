# Table

One table component for every list in the product: sticky header on surface-sunken, comfortable rows, hover on surface-hover, numbers aligned to the end with tabular figures, row actions behind one "⋯" button.

**Columns.** The first column names the record by what a person recognises (customer name, policy number) with a secondary line under it; status is a Badge; dates and money are `is-num` and never wrap. Header labels come from the dictionary — there are English headers on several screens today; each needs its Arabic cell.

**Footer.** Count and paging («عرض 1–50 من 79») live in `ws-table-foot`. `Pagination.tsx` exists and is used by 0 screens today.

**Empty and loading.** An empty table shows EmptyState inside the frame; loading shows Skeleton rows of the same height.

**Don't.** Show an internal id; let a money cell break onto two lines; put more than one button per row outside the "⋯" menu.
