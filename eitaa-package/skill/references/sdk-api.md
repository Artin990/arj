# Eitaa WebApp SDK — complete reference

All access goes through `window.Eitaa.WebApp` (may be `undefined` outside Eitaa).
The kit is a Telegram Mini Apps clone: CSS vars use the `--tg-` prefix.

## Load

```html
<script src="https://developer.eitaa.com/eitaa-web-app.js"></script>
```

Must be the first script, inside `<head>`. Self-hosting is explicitly discouraged
(updates, security, client compatibility, support).

## Fields

| field | type | notes |
|---|---|---|
| `initData` | string | raw signed query string — server-side validation only |
| `initDataUnsafe` | object | parsed; **never trust** (display only) |
| `version` | string | kit version |
| `platform` | string | android / desktop / web |
| `colorScheme` | string | `light` / `dark`, also `var(--tg-color-scheme)` |
| `themeParams` | object | see theme table |
| `isExpanded` / `isActive` / `isFullscreen` | bool | |
| `isSpeakerOn` | bool | true = speaker, false = earpiece |
| `isOrientationLocked` | bool | |
| `isWindowSecureEnabled` | bool | screenshot/recording blocking |
| `bottomBarColor`, `headerColor`, `backgroundColor` | string | `#RRGGBB` |
| `isClosingConfirmationEnabled` | bool | |
| `isVerticalSwipesEnabled` | bool | |
| `safeAreaInset` | `{top,right,bottom,left}` | also `--tg-safe-area-inset-*` |
| `contentSafeAreaInset` | `{top,right,bottom,left}` | also `--tg-content-safe-area-inset-*` |
| `viewportHeight` | float | live, jitters during animation — not for pinning |
| `viewportStableHeight` | float | `--tg-viewport-stable-height`; use this instead |

## Objects

`MainButton`, `SecondaryButton` (both `BottomButton`), `BackButton`, `SettingsButton`,
`HapticFeedback`, `Accelerometer`, `DeviceOrientation`, `Gyroscope`, `BiometricManager`.

### BottomButton

| member | type | notes |
|---|---|---|
| `type` | string | `main` / `secondary` |
| `text` | string | default `Continue` / `Cancel` |
| `color` / `textColor` | string | from `themeParams.button_color` etc. |
| `isVisible` | bool | default false |
| `isActive` | bool | default true |
| `hasShineEffect` | bool | secondary only, and only when both buttons are visible |
| `position` | string | secondary only: `left`(default)/`right`/`top`/`bottom` |
| `isProgressVisible` | bool | read-only |
| `setText(text)`, `onClick(cb)`, `offClick(cb)` | fn | aliases of `onEvent('mainButtonClicked')` |
| `show()`, `hide()`, `enable()`, `disable()` | fn | `show()` on main hides the attach-menu entry |
| `showProgress(leaveActive?)`, `hideProgress()` | fn | |
| `setParams({text,color,text_color,is_active,is_visible,position,has_shine_effect})` | fn | **snake_case** |

### BackButton / SettingsButton

`isVisible`, `show()`, `hide()`, `onClick(cb)`, `offClick(cb)`.
Review requires `show()` on inner pages, `hide()` on the root page.

### HapticFeedback

`impactOccurred('light'|'medium'|'heavy'|'rigid'|'soft')`,
`notificationOccurred('error'|'success'|'warning')`,
`selectionChanged()` — for a changed selection, not for confirmation.

### Sensors

Each: `isStarted`, live values, `start(params, cb)`, `stop(cb)`.

- `Accelerometer`: `x,y,z` m/s²; `start({refresh_rate})`
- `DeviceOrientation`: `alpha,beta,gamma` radians + `absolute`; `start({refresh_rate, need_absolute})`
- `Gyroscope`: `x,y,z` rad/s; `start({refresh_rate})`

`refresh_rate` 20–1000 ms (default 1000), may not be honored on all platforms.

### BiometricManager (Android only, kit ≥ v1.6)

`isInited`, `isBiometricAvailable`, `isAccessRequested`, `isAccessGranted`,
`isBiometricTokenSaved`, `deviceId`, `init(cb)`, `requestAccess({reason}, cb)`,
`authenticate({reason}, cb)` (second callback arg = token), `updateBiometricToken(token, cb)`,
`openSettings()`. `reason` ≤128 chars. All return the manager (chainable).

## Methods

| method | notes |
|---|---|
| `isVersionAtLeast(v)` | gate every newer feature with this |
| `setHeaderColor(c)` / `setBackgroundColor(c)` | `#RRGGBB`, or `bg_color` / `secondary_bg_color` |
| `setBottomBarColor(c)` | |
| `enableClosingConfirmation()` / `disableClosingConfirmation()` | |
| `enableVerticalSwipes()` / `disableVerticalSwipes()` | disable only if your own swipes conflict |
| `onEvent(type, handler)` / `offEvent(type, handler)` | `this` inside the handler = WebApp |
| `openLink(url, {try_instant_view, try_browser})` | external browser; **user gesture only**; payment gateways go here |
| `openEitaaLink(url)` | opens inside Eitaa, app stays open |
| `showPopup({title,message,buttons}, cb)` | title 0–64, message 1–256, 1–3 buttons |
| `showAlert(message, cb)` | |
| `showConfirm(message, cb)` | cb receives a boolean |
| `showScanQrPopup({text}, cb)` / `closeScanQrPopup()` | cb returning `true` closes the popup |
| `requestWriteAccess(cb)` | permission to message the user |
| `requestContact(cb)` | cb(bool, phoneWithHash); **not** a login method |
| `ready()` | hide the loader — call after preload |
| `expand()` | max height |
| `close()` | close the app |
| `addToHomeScreen()` / `checkHomeScreenStatus()` | |
| `lockOrientation()` / `unlockOrientation()` | |
| `requestFullscreen()` / `exitFullscreen()` | |
| `downloadFile({url, file_name})` | url must be HTTPS |
| `enableWindowSecure()` / `disableWindowSecure()` | block screenshots/recording |
| `requestToggleSpeaker()` | speaker ↔ earpiece |

## Events

| eventType | handler payload / note |
|---|---|
| `themeChanged` | none; read `this.themeParams`, `this.colorScheme` |
| `viewportChanged` | `{isStateStable}`; `this.viewportHeight` |
| `activated` / `deactivated` | none |
| `safeAreaChanged` / `contentSafeAreaChanged` | none; read the matching inset property |
| `mainButtonClicked` / `backButtonClicked` / `settingsButtonClicked` | none |
| `popupClosed` | `{button_id}` (null if dismissed) |
| `qrTextReceived` | `{data}` |
| `scanQrPopupClosed` | none |
| `writeAccessRequested` | `{status: 'allowed' or 'cancelled'}` |
| `contactRequested` | `{status: 'sent' or 'cancelled'}` (+ phone payload) |
| `fullscreenChanged` | none; `this.isFullscreen` |
| `fullscreenFailed` | `{error: 'UNSUPPORTED' or 'ALREADY_FULLSCREEN'}` |
| `homeScreenAdded` | none |
| `homeScreenChecked` | `{status: 'unsupported' or 'unknown' or 'added' or 'missed'}` |

## initData

### WebAppInitData

| field | type | notes |
|---|---|---|
| `query_id` | string? | session id |
| `user` | WebAppUser? | |
| `chat_type` | string? | `private` / `group` / `channelOrSupergroup` — mini-app from a direct link only |
| `chat_instance` | string? | mini-app from a direct link only |
| `start_param` | string? | also GET `tgWebAppStartParam` |
| `auth_date` | int | unix seconds |
| `device_id` | string | device+account fingerprint; bind it to the session |
| `hash` | string | signature over the other fields |

### WebAppUser

`id` (≤52-bit int → BIGINT), `first_name`, `last_name?`, `language_code?`,
`allows_write_to_pm?` (true = you may message them).
No `username`, no `photo_url` in this table.

## ThemeParams → CSS

`bg_color`, `text_color`, `hint_color`, `link_color`, `button_color`, `button_text_color`,
`secondary_bg_color`, `header_bg_color`, `accent_text_color`, `section_bg_color`,
`section_header_text_color`, `section_separator_color`, `subtitle_text_color`,
`destructive_text_color`, `bottom_bar_bg_color`.

Exposed as `--tg-theme-<name-with-dashes>` (e.g. `var(--tg-theme-secondary-bg-color)`).
Plus `--tg-color-scheme`, `--tg-viewport-height`, `--tg-viewport-stable-height`,
`--tg-safe-area-inset-*`, `--tg-content-safe-area-inset-*`.

## Popups

`PopupParams {title?, message, buttons?}`; `PopupButton {id?, type?, text?}` with
`type` in `default | ok | close | cancel | destructive` (text required for default/destructive).
`ScanQrPopupParams {text?}` (0–64 chars).

## Distribution helpers

- Start parameter (mini-app only): `https://eitaa.com/{username_app}/{shortname}?startapp=data`
- Floating button: append `?btn=<button text>` (combinable with `startapp`)
- Share: `openEitaaLink('https://eitaa.com/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text))`
  (url only → url becomes the message text)
- Programmatic messaging: `/api/app/sendMessage` — see `initdata-validation.md`
