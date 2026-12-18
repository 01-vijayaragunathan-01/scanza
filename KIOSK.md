# Kiosk setup guide

A **kiosk** is a screen where guests pick their food and get an order number. It is just a web page
(`https://{your-restaurant}.scanzaa.in/kiosk`), so it runs on a tablet, a countertop touch screen or a floor-standing
kiosk. Guests never pay on the kiosk: they take the number to the counter and pay there.

Two things to know first:

- **Kiosk ordering must be on** in the restaurant's Settings, or the Kiosks page stays locked.
- **A kiosk screen is "paired" once** with a 6-digit code. After that it remembers itself, even after a restart.

---

## 1. Add the kiosk and pair the screen (every kiosk, 2 minutes)

1. Sign in to the dashboard as **Owner or Manager** → **Kiosks** → **Add kiosk**. Give it a name staff will
   recognise, e.g. "Front counter".
2. A **6-digit code** appears. It works **once** and runs out after **10 minutes**.
3. On the kiosk screen open the address shown on that page (`https://{restaurant}.scanzaa.in/kiosk`).
4. Type the code on the on-screen keypad. The screen shows **Tap to order** and the kiosk turns **Online** in the
   dashboard.

Good to know:

- **Code ran out or was typed wrong too often?** Open **Kiosks** → the kiosk's **⋯ menu** → **Show a new code**.
- **Moving the kiosk to another screen, or a tablet was lost?** Use **Disconnect** (the old screen stops at once and
  asks for a code), then make a new code for the new screen.
- **Kiosk shows "Not seen lately"?** The screen is off, asleep or has no internet. It reports in about once a minute.
- You can have up to **20 kiosks** per restaurant. Orders show the kiosk as the place (**Kiosk · Dine in** or
  **Kiosk · Takeaway**) on Live orders, the Kitchen screen and in Billing, and start as **New** until staff accept them.

## 2. What guests see

**Tap to order → Dine in or Takeaway → menu → Place order → order number.**

- Sold-out dishes show as **Sold out** and cannot be added. The menu refreshes by itself every minute.
- Prices include or add GST exactly like your bills (Billing settings → "Menu prices include GST").
- After **50 seconds** without a touch the screen asks "Are you still there?". After **60 seconds** it clears the
  half-finished order and goes back to **Tap to order**, ready for the next guest.
- The order-number screen goes back to the start by itself after 20 seconds.
- Text and buttons grow with the screen: 10–13" tablets up to 32" portrait kiosks.

---

## 3. Making the screen a real kiosk

The goal in every case: **the browser fills the screen, guests cannot leave the page, the screen never sleeps, and it
opens the kiosk page by itself after a restart.** Pick the one that matches your hardware.

### Android tablet

1. Install **Chrome**, open the kiosk address, and pair it (step 1 above).
2. **Add it to the home screen** (Chrome menu → *Add to Home screen* → *Install*). It then opens full screen with
   no address bar.
3. **Lock the tablet to that app** so guests cannot leave it:
   - **Screen pinning** (built in): Settings → Security → *App pinning* (or *Pin windows*) → on. Open the app, open
     Recents, tap the app icon → **Pin**. Unpin by holding Back and Overview together (or the gesture your phone shows).
   - Or install a kiosk-browser app (for example **Fully Kiosk Browser**) and set its start URL to the kiosk address.
     It adds auto-start on boot, "keep screen on" and a locked-down mode.
4. Settings → Display → **Screen timeout: never** (or "stay awake while charging"), and keep it on its charger.

### iPad

1. Open the kiosk address in **Safari** and pair it. Share → **Add to Home Screen** so it opens full screen.
2. Settings → Accessibility → **Guided Access** → on, set a passcode. Open the home-screen app, triple-click the
   side/home button → **Start**. Guests cannot leave the app.
3. Settings → Display & Brightness → **Auto-Lock: Never**. Keep it on its charger.

### Countertop or floor-standing touch kiosk (Windows)

1. Install **Google Chrome**. Pair the screen once: open the kiosk address in Chrome and type the code.
2. Make a shortcut with this target (change the address), and put it in the **Startup** folder
   (press `Win + R`, type `shell:startup`):

   ```
   "C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk --noerrdialogs --disable-infobars --overscroll-history-navigation=0 --disable-pinch https://YOUR-RESTAURANT.scanzaa.in/kiosk
   ```

3. Make Windows start without a login prompt (Settings → Accounts → Sign-in options, or a dedicated "kiosk" user with
   automatic sign-in), and set **Power → Sleep: Never**, **Turn off the screen: Never**.
4. To leave kiosk mode for maintenance press `Alt + F4`, or `Ctrl + Alt + Delete` → Task Manager.

> For a stronger lock (no way out at all), use Windows **Assigned access** (Settings → Accounts → Other users → *Set
> up a kiosk*) with Microsoft Edge in kiosk mode. Edge's command line is the same idea:
> `msedge.exe --kiosk https://YOUR-RESTAURANT.scanzaa.in/kiosk --edge-kiosk-type=fullscreen`

### Countertop or floor-standing kiosk (Linux / Raspberry Pi / Chromebox)

Auto-start Chromium in kiosk mode, for example with a `~/.config/autostart/kiosk.desktop` file:

```
[Desktop Entry]
Type=Application
Name=Scanzaa kiosk
Exec=chromium-browser --kiosk --noerrdialogs --disable-infobars --disable-pinch https://YOUR-RESTAURANT.scanzaa.in/kiosk
```

Also switch off screen blanking (`xset s off -dpms`, or the desktop's power settings).

---

## 4. Troubleshooting

| What you see                          | What to do                                                                                      |
| ------------------------------------- | ----------------------------------------------------------------------------------------------- |
| "Connect this screen" keeps coming up | The code ran out, or the browser clears cookies on exit. Allow cookies/site data and pair again. |
| "That code is wrong or has run out"   | Make a new code (Kiosks → ⋯ → Show a new code). Too many wrong tries lock the keypad for a few minutes. |
| "Ordering here is paused"             | Kiosk ordering is switched off in Settings. Switch it on again.                                  |
| "Can't connect right now"             | No internet. The screen tries again by itself; check the Wi-Fi or cable.                         |
| Kiosk **Not seen lately** in the dashboard | Screen off or offline. Wake it, check the internet.                                         |
| Several kiosks on one Wi-Fi           | Fine. Each screen is limited on its own, so one busy kiosk never blocks another.                 |
| A kiosk was stolen or replaced        | Kiosks → ⋯ → **Disconnect** (or **Remove**). The old screen stops working immediately.           |

## 5. At the counter: from order number to bill

1. The guest tells staff the **order number** shown on the kiosk (for example 14).
2. In **Billing → To bill**, type it in **Find by order number**. Only that order is shown (it appears as "Kiosk #14").
   When exactly one order matches, press **Enter** to create its bill, or tap **Create bill**.
3. Print the bill (**Print bill**) and take the payment: cash, UPI, card or other. Then **Mark paid**.

The bill prints through the browser's normal print window, so **any printer works** (80 mm or 58 mm thermal, or A4).
To skip the print window on the cashier's computer, start Chrome with `--kiosk-printing`: it then prints straight to the
default printer.

## 6. Not included

- **A printer on the kiosk** (order-number slip) and a **"Now serving" TV screen**: the guest reads the number from the
  kiosk screen and says it at the counter. They can be added later if the restaurant wants them.
- **Taking payment on the kiosk**: payment happens at the counter and is recorded in Billing.
