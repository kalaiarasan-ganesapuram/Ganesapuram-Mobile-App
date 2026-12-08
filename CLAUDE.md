@AGENTS.md

# G One — Ganesapuram mobile app

Expo/React Native client for the Ganesapuram UPR community. Pairs with **Ganesapuram-Mobile-App-Server** (Express + Salesforce).

## Stack

- Expo ~54, React Native 0.81, React 19, TypeScript
- App id: `com.gone.app` · display name **G One** · npm name `g-one`
- Navigation: 4 bottom tabs (Home, Events, Members, More) + stack screens from More
- State: React context (`Auth`, `Theme`, `Toast`, `Notification`, `Refresh`)

## Commands

```sh
npm start          # Expo
npm run android
npm run ios
npm run web
```

Point a dev build at a local API with `EXPO_PUBLIC_API_URL`. Release builds use `https://ganesapuram-mobile-app-server.vercel.app/`.

## Layout

| Path | Role |
| --- | --- |
| `App.tsx` | Providers + fonts |
| `src/api/index.ts` | All HTTP + URL helpers (certificates, tickets, images, Blue Moon, quiz) |
| `src/context/AuthContext.tsx` | OTP session, single-device check, push token, heartbeat |
| `src/navigation/AppNavigator.tsx` | Tabs + stack, app bar |
| `src/screens/` | Feature screens; `bluemoon/` for trip booking UI |
| `src/theme/` | Colours, type, spacing |

## Auth & membership

- Storage keys: `upr_member_session`, `upr_session_token`
- Restored sessions missing required profile keys (incl. `type`) are cleared — force re-login
- `member.type === 'UPR'` unlocks UPR-only More entries (e.g. About)
- `isBlueMoonAdmin` shows admin UI; server re-validates every admin API call

## Product rules

- UI copy is mostly Tamil — keep existing strings unless asked to change them
- Certificates / trip tickets are Experience Cloud Visualforce PDFs — link out, do not rebuild
- Image URLs: strip trailing slash on `BASE_URL` before concatenating `/api/member/image/...`
- Presence, push clear, quiz warnings, and `logError` must stay best-effort (never block UX)
- Read Expo versioned docs linked from `AGENTS.md` before changing Expo APIs

## Related

- Server repo: `Ganesapuram-Mobile-App-Server` (routes under `/api/member`, `/api/community`, `/api/bluemoon`, `/api/quiz`, …)
- Desktop overview: parent Desktop `CLAUDE.md` (Developer Console + ganesapuram)
