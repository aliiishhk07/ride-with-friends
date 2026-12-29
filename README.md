# Ride with Friends

Made by Team Ashhk • Powered by Alishhk
Ride Together. Explore India. Live the Journey.

## Play (no installation)
Double-click `dist/index.html` (Chrome or Edge).

## Multiplayer (up to 6 players)
Needs Node.js LTS (nodejs.org) on ONE PC, the host. Friends only need a browser.

**Same Wi-Fi**
1. Host: double-click `start-multiplayer.bat`. If Windows Firewall asks, allow on **Private networks**.
2. Game: Multiplayer → Create private room → Copy invite → send the link to your friend.
3. Friend: opens the link on the same Wi-Fi, types a name, presses Join room.

**Over the internet (free, temporary link)**
1. Once, in PowerShell: `winget install --id Cloudflare.cloudflared`
2. Host: start `start-multiplayer.bat`, then `start-internet.bat`.
3. Open the `https://….trycloudflare.com` link it prints **yourself**, create the room there, and send the invite.
The link changes every time, the host PC must stay on, and Cloudflare gives no uptime guarantee for these links.
`render.yaml` is an optional, not-yet-tried recipe for a fixed link on Render's free plan (sleeps after 15 idle minutes).

**How it works:** the server owns rooms, time, weather and traffic, and rejects impossible moves. Each browser still
simulates its own bike, fuel, money and missions, so this blocks teleporting but is not full cheat protection.

## Develop (Windows, VS Code)
1. Install Node.js LTS from nodejs.org.
2. Open this folder in VS Code, then open Terminal.
3. `npm install`, then `npm run dev`, then open the shown http://localhost:5173 link.

`npm test` runs physics tests. `npm run build` makes a new `dist/index.html`.

## Controls
| Action | Keys |
|---|---|
| Walk / run | WASD or arrows / Shift |
| Get on / off | E |
| Accelerate / brake | W / S (release and press S again to reverse) |
| Steer / hard brake | A, D / Space |
| First / third person | V |
| Horn / sound on-off | H / M |
| Jump 3 hours ahead / change weather | T / G |
| Missions | J |
| Refuel (hold) or repair | F |
| Roadside help when stranded | B |
| Look / zoom | Mouse drag / wheel |
| Reset / pause | R / Esc |

## Phone
Open the multiplayer server link on the phone (same Wi-Fi). On-screen buttons appear automatically; drag the view to look around.

## Files
- `src/sim/` physics and layout (no graphics, unit tested)
- `src/entities/` character and motorcycle models and animation
- `src/world/world.ts` road, trees, houses, signs
- `src/core/` input, camera, maths
- `src/game.ts` on-foot / riding rules; `src/main.ts` renderer and UI

## Physics
A small custom model at a fixed 120 Hz step (surface grip, speed-sensitive steering, lean, visual suspension).
No physics library yet; cars, slopes or bike-to-traffic collisions would be a reason to add one.

## Not built yet
Ambient sounds, pedestrians, overtaking, saving progress, map screen, Android APK.
