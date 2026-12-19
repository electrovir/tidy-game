# Tagging tidy items

Use the [tag definitions](../packages/scripts/src/item-tag-descriptions.ts) when editing `art/items/<theme>/manifest.json`. The definitions are for AI tagging only. The game displays the existing bucket labels.

1. Open the PNG. Name the whole thing a player would pick up at icon size. Use the manifest name to check details that are hard to see.
2. Try “This is a \_\_\_” for each proposed tag. Drop any tag that needs “wears,” “contains,” “looks like,” “is used with,” or “has a picture of.” A crowned donut is a dessert. A crown on its own is headwear. A crown-shaped pillow is still a pillow.
3. For a set, identify what is being presented. A serving of soup is a meal. An empty soup bowl is tableware. A doll holding a guitar is a toy. Only a playable musical instrument gets `instrument`.
4. Keep every category that independently describes the item. A cupcake is both `cake` and `dessert`. The generator uses the overlap to avoid offering two valid destinations. Skip colors, themes and decorative details. Use a descriptive tag such as `storage` for an item with no fitting bucket.
5. Reserve `living-creature` for creatures players collect separately. A living owl gets `bird` and `living-creature`. An owl plush gets `plush` and `toy`. A printed face alone never makes an item alive.

Review the images grouped by tag. Would every item make sense under that bucket label without seeing its filename? Check lookalikes against the definitions. If a new meaning is necessary, give it its own key and definition. Run `npm run build:assets` to check the vocabulary and rebuild the catalog.
