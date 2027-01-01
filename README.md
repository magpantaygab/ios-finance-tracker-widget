# Money Widget

An iPhone widget for logging what you spend and earn. Every entry goes into your own Google Sheet, which updates your wallet balances and monthly totals by itself.

- Log money spent, money earned and transfers between your wallets.
- See this month's spending on your Home Screen.
- Open a wallet page where balances stay hidden until you tap them.
- Set a monthly limit for each spending category.
- Fix or delete recent entries, and add, rename or remove wallets.

It runs in [Scriptable](https://apps.apple.com/app/id1405459188), a free app that runs scripts on iPhone. There is no account to create and no server to pay for.

## Contents

- [How it works](#how-it-works)
- [What you need](#what-you-need)
- [Setup](#setup)
- [Using it](#using-it)
- [Make it yours](#make-it-yours)
- [Privacy and security](#privacy-and-security)
- [Updating](#updating)
- [Troubleshooting](#troubleshooting)

## How it works

```
iPhone widget  ⇄  Google Apps Script  ⇄  Your Google Sheet
(Money Widget.js)      (Code.gs)          (balances and Log tab)
```

1. You log something on your iPhone.
2. The iPhone sends it to a small script that lives inside your Google Sheet.
3. The script checks the entry and adds one row to a tab named **Log**.
4. Formulas in the sheet recalculate your balances and this month's totals.
5. The new numbers go back to your iPhone.

The sheet holds the real record. The iPhone keeps a copy of the latest numbers so that it opens quickly.

| File | What it is |
| --- | --- |
| `template.csv` | A blank budget sheet in the layout the script expects |
| `Code.gs` | The script that goes inside your Google Sheet |
| `Money Widget.js` | The script that goes in Scriptable on your iPhone |

## What you need

- An iPhone with **iOS 17 or later**. The see-through background needs **iOS 27.2 or later**. Older versions show a dark background instead.
- The free [Scriptable](https://apps.apple.com/app/id1405459188) app.
- A Google account.
- A computer for the sheet part of the setup.

If you don't use dollars, or you want different categories, read [Make it yours](#make-it-yours) before you start. Those edits are easier to make first.

## Setup

### Part 1: Make your sheet (on a computer)

1. Download `template.csv` from this repository.
2. Create a [new Google Sheet](https://sheets.new).
3. Choose **File > Import > Upload** and pick `template.csv`.
4. For the import location, choose **Replace current sheet**. Keep the option to convert text to numbers, dates and formulas turned on, then import.
5. Under **SAVINGS**, replace Cash, Bank and E-wallet with your own wallets, and type what each one holds now in the **ACTUAL** column. You can add more wallets later from your iPhone.
6. Choose **File > Settings** and check that the **Time zone** is yours.

Keep the headings and the TOTAL rows where they are, because the script finds its way around by them. Keep the budget as the first tab.

### Part 2: Add the script to the sheet

1. In the sheet, choose **Extensions > Apps Script**.
2. Delete what is in the editor, paste in all of `Code.gs`, and save.
3. Go back to the sheet and reload the page. After a few seconds, a **Money widget** menu appears beside Help.
4. Choose **Money widget > 1. Set up this sheet**.
5. Google asks for permission the first time. Choose your account and allow access. If you see a warning that Google hasn't verified the app, click **Advanced**, then **Go to** your project. The warning appears because this is your own private copy of the script. The script should only ask for the spreadsheet it is installed in, so stop if it asks for more.
6. If nothing happens after you allow access, choose **1. Set up this sheet** again. A message tells you how many cells were set up.

You now have a **Log** tab, and your balances should be the same as before.

### Part 3: Give the script a web address

1. In the Apps Script editor, choose **Deploy > New deployment**.
2. Click the gear beside **Select type** and choose **Web app**.
3. Set **Execute as** to **Me**, and **Who has access** to **Anyone**.
4. Click **Deploy** and copy the **Web app URL**. It starts with `https://script.google.com/macros/s/` and ends with `/exec`.

"Anyone" lets your iPhone reach the script without signing in to Google. The script still refuses every request that doesn't carry your iPhone's key. See [Privacy and security](#privacy-and-security).

### Part 4: Connect your iPhone

1. Install [Scriptable](https://apps.apple.com/app/id1405459188).
2. Open `Money Widget.js` from this repository on your iPhone and copy all of it.
3. In Scriptable, tap **+**, paste the code, and name the script exactly **Money Widget**.
4. On your computer, choose **Money widget > 2. Connect iPhone** in the sheet. It shows a one-time code that works once, within 24 hours.
5. On your iPhone, run **Money Widget** in Scriptable. Enter the web address and the code, then tap **Connect**. You should see "Connected".

### Part 5: Add the widget

1. Touch and hold your Home Screen and add a **Scriptable** widget. The medium size is the easiest to read, and the small size works too.
2. Touch and hold the new widget, then tap **Edit Widget**.
3. Set **Script** to **Money Widget**. If there is a **When Interacting** option, set it to **Run Script**.

Log a small test entry and check that it appears in the **Log** tab. You can delete it from **Recent entries** afterwards.

## Using it

### The widget

Tap a tab on the widget to switch its view.

| View | What it shows | What a tap opens |
| --- | --- | --- |
| **Wallet** | Your wallet icons, with the total hidden | The wallet page |
| **Spent** | This month's spending, today's spending and your biggest categories | The form for logging money |
| **Clear** | Only your wallpaper, or a picture you pick on iOS older than 27.2 | Goes back to Wallet |

Spending amounts are always visible in the Spent view. A category turns red when it goes over its limit.

### Log money

1. Tap the widget in the Spent view, or tap **Log money** on the wallet page.
2. Pick **Spent**, **Earned** or **Transfer**.
3. Enter the amount, then pick the wallet and the category. For a transfer, pick the wallet the money leaves and the one it goes to.
4. Change the date if it happened earlier, and add a note if you like.
5. Tap **Save**.

Transfers move money between your wallets and don't count as spending or income.

### The wallet page

- **See a balance:** tap a wallet card. Tap the eye icon to show or hide every balance and the total. They are hidden again each time you open the page.
- **Add a wallet:** tap **Add**, then enter its name, balance and icon. There is room for 20.
- **Rename a wallet or change its icon:** open its card and tap **Edit**. Its earlier entries follow the new name.
- **Remove a wallet:** open its card, tap **Edit**, then **Remove wallet**. The wallet has to be empty first, so move its money out with a transfer.
- **Set monthly limits:** tap **Set limits**. Leave a category empty for no limit.
- **Fix a mistake:** tap an entry under **Recent entries** to edit or delete it. The list holds your latest 50 entries.

### Without a connection

New entries are saved on the iPhone and sent the next time you open the wallet page or form with a connection. The widget shows how many are waiting. Editing, deleting, and changing wallets or limits need a connection.

## Make it yours

Make the code changes before you paste the scripts. If you have already set up, follow [Updating](#updating) after you change `Code.gs`.

### Currency

In `Money Widget.js`, change the currency symbol in the two `amountText` functions, and in the `<b aria-hidden="true">$</b>` beside the amount box. Leave every other `$` alone, because the code uses it for other things.

Type amounts with a point for decimals, such as `45.50`. Commas are ignored, so `45,50` would be saved as 4,550.

### Time zone

In your sheet, choose **File > Settings** and check that **Time zone** is yours. The sheet uses it to decide when a new month starts.

### Categories

The categories are listed near the top of `Code.gs`:

```js
const SPENT = ['Home', 'Transportation', 'Daily living', 'Entertainment', 'Health', 'Vacation / Holiday'];
const EARNED = ['Salary', 'Side income', 'Other'];
```

- **Earned:** edit the list however you like.
- **Spent:** each name must also be a section heading in column G of the sheet, spelled the same way. To rename one, change it in both places. To add one, copy a whole section in the sheet, including its TOTAL row, and include that TOTAL in the TOTAL EXPENSES formulas. Keep everything within the first 66 rows.

If you change categories after you have logged entries, the old entries keep the old names and no longer count toward a section.

### Using your own sheet

The script can work with an existing budget if its first tab follows the layout of `template.csv`. Make a copy of your sheet and try it there first. If setup can't find something it needs, it stops with a message and leaves the cells unchanged.

Setup changes TOTAL INCOME so that it counts only the INCOME section, and adds formulas to your wallet balances.

## Privacy and security

- **Your data stays between your iPhone and your Google account.** The people who wrote this can't see your sheet, and nothing is sent to them.
- **Your iPhone makes its own secret key** when it connects, and keeps it in the iPhone's Keychain. The key never appears on screen.
- **The web address alone gives no access.** Still, keep it and the one-time code to yourself.
- **Anyone who can edit your sheet can connect their own iPhone to it.** Share it with care.
- **Recent balances and entries are stored on your iPhone** in Scriptable's files. Anyone who can unlock your iPhone can open the wallet page.
- **One iPhone at a time.** Connecting another iPhone disconnects the first. If you lose your iPhone, connect a new one, and the old key stops working.

Before you share your own version of this project, check that it doesn't contain your web address, sheet link or amounts.

## Updating

**On your iPhone:** open **Money Widget** in Scriptable, select everything, and paste the new `Money Widget.js` over it. You stay connected.

**In your sheet:**

1. Paste the new `Code.gs` into the Apps Script editor and save.
2. Choose **Money widget > 1. Set up this sheet** in the sheet. It only changes what isn't set up yet.
3. In the Apps Script editor, choose **Deploy > Manage deployments**, select your deployment and click the pencil.
4. Under **Version**, choose **New version**, then click **Deploy**. Your web address stays the same.

If you skip steps 3 and 4, your iPhone keeps using the old script.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| No **Money widget** menu | Save the script, reload the sheet and wait a few seconds. |
| "Could not find ... in the sheet" | A heading is missing or spelled differently. Compare your first tab with `template.csv`. |
| "This code has expired" | Make a new code with **2. Connect iPhone**. Each new code cancels the last one, and five wrong tries cancel it too. |
| "The sheet did not answer" | Check that the address ends in `/exec` and that **Who has access** is **Anyone**. Some work and school accounts don't offer that choice, so use a personal account. |
| "Wrong key. Connect the iPhone again" | Another iPhone was connected after yours. Make a new code and connect again. |
| "The sheet's script needs an update" | Follow [Updating](#updating) for the sheet, including the new version. |
| "Exceeded maximum execution time" in the sheet | This can happen when a message box stays open for a long time. Close it and carry on. |
| "Offline, as of ..." on the widget | The widget couldn't reach your sheet and is showing saved numbers. |
| A blank white page | Wait about six seconds, then close it. The script switches to simple pop-up questions. To go back, choose **Try the full page again**. |
| The widget shows old numbers | iOS decides when widgets refresh. Open the wallet page to get the latest numbers. |

To switch to a different sheet, open the wallet page, tap **Connect another sheet** at the bottom, then close the page.
