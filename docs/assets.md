# Assets

Lines marked _(guessed)_ were proposed by the agent and accepted without changes; the rest came from the user's choices or from measured pilot results.

## Art direction

-   **Mood:** a cozy, satisfying tidy-up. A warm room full of a pleasant mess that feels good to clear. _(guessed)_
-   **Camera and scale:** an illustrated room seen from one corner, looking down at about 30° and turned about 45°, like Tidy Room!. The room fills any screen, from a phone held upright (about 360x740) to a 1280x800 landscape screen. The three containers always sit along the top edge. Each item is drawn at a size set by its real-world size class (small, medium, large). On a phone the smallest item is still big enough to tap (about 44 CSS px), so smaller screens get fewer items per room. Item art is 256 px, and large items may need 512 px. _(angles, size classes, tap size, and per-screen item counts guessed)_
-   **Piles:** items overlap and hide under each other, and digging through the pile is part of play, like Tidy Room!.
-   **HUD:** the three containers and a small tray. An item that fits no open container waits in the tray, and the room is lost when the tray is full and no uncovered item fits a container.
-   **Containers:** each room has its own containers, drawn in the same style as the items, for example crates in the kitchen, toy chests in the bedroom, and planters in the garden. Each one shows the item it wants and how full it is. _(examples guessed)_
-   **Shapes:** items keep their real shapes, a little chunky and rounded. Containers, the HUD, and menus are rounded and soft. _(guessed)_
-   **Values:** items are the brightest and most saturated things on screen. The room behind them (walls, floor, built-in furniture) stays softer and lower in contrast so the pile reads. _(guessed)_
-   **Palette:** warm pastels. Each room theme picks its wall and floor colors and one accent color for its containers. Lights lean warm and shadows lean cool.
-   **Detail:** on the items and the pile. The room has furniture and walls, but it is simpler than the items. _(guessed)_
-   **Rules:** one illustrated 2D style for every item, container, and room: flat color fills, one soft shade step, one highlight, and one warm dark-brown outline. Every item is drawn from the same corner view. No 3D renders, photos, or pixel art mixed in.
-   **Signature:** a soft pool of warm lamplight in the room that grows brighter as the room gets tidier. _(guessed)_
-   **Avoid:** copying Tidy Room!'s own art, layout, or blue bins. It guides the look and is never copied. Also avoid licensed characters and logos, retail packaging, and realistic firearms. Toy, ray, and fantasy weapons are fine. _(guessed)_

<!-- cspell:words cwebp dwebp -->

## Item art

Follow the [item tagging guide](item-tagging.md) when adding or reviewing a manifest.

-   Items, containers, and rooms are 2D illustrations made with AI image generation. Each one is generated from a shared style prompt and reference sheet, then checked by hand, with a consistency pass over each room's full set.
-   The original artwork is in `art/items` and `art/rooms`. `npm run build` and `npm start` convert it into the catalog and WebPs the game loads, which are not committed. Both need `cwebp` and `dwebp` installed.

## Sound bible

-   **Character:** soft and tactile household sounds: wood, cardboard, cloth, and ceramic. Each item has a material class (hard, soft, metal, glass, paper) that picks its pickup and drop sound. UI uses soft wooden blips. _(guessed)_
-   **Music role:** calm and unhurried. A warm lo-fi or cozy acoustic loop that changes instrument color per room theme. It thins out to near silence while a box fills and swells when a room is cleared. _(guessed)_
-   **Mix priority:** a box filling up and a room cleared are loudest. Dropping into the right box comes next. Pickups and floor drops are quiet, because they happen constantly. Music sits lowest. _(guessed)_

| Event              | Trigger                                          | Priority | Variation                                      | Bus     |
| ------------------ | ------------------------------------------------ | -------- | ---------------------------------------------- | ------- |
| Pick up            | An item leaves the floor or a stack              | Low      | Per material class, ±small pitch               | Effects |
| Drop on floor      | An item is released away from a box              | Low      | Per material class, ±small pitch               | Effects |
| Right box          | An item lands in its matching box                | Medium   | Pitch steps up with the box's fill count       | Effects |
| Wrong box          | An item is offered to a box that doesn't take it | Medium   | A soft, low bump. Never harsh.                 | Effects |
| Box full           | A box takes its last item                        | High     | One chime, then the next container slides in   | Effects |
| Room cleared       | The last item is boxed                           | Highest  | A short fanfare in the room's instrument color | Effects |
| UI move and select | Menu navigation                                  | Low      | Two pitches, move and confirm                  | Effects |

Player count is not designed yet. If the game has local multiplayer, each player's sounds get their own pitch offset. _(guessed)_
