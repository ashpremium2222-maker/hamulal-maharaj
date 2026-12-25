# HAMULAL MAHARAJ workspace

## MongoDB synchronization

Install Node.js, run `npm install`, copy `.env.example` to `.env` and fill in the Atlas credentials and a long random `SYNC_ACCESS_KEY`. Never commit `.env`. Run `npm start` and open http://127.0.0.1:3000/. The loopback server connects automatically. Changes are saved locally and synchronized to the shared Atlas workspace. Concurrent changes are checked by revision and conflicts require a choice.

For Vercel, configure MONGODB_URI, MONGODB_USERNAME, MONGODB_PASSWORD, MONGODB_DATABASE and SYNC_ACCESS_KEY as server-side environment variables and redeploy. The API route requires the sync access key in the browser. Use HTTPS and share the key only with trusted operators. Vercel request limits apply.

To migrate records from an older file-based installation, use Settings & backup to download a JSON backup there, then restore it in the connected workspace. The two browser origins have separate local storage. If Atlas already contains data, review the sync conflict before choosing a workspace.

The database holds one shared workspace snapshot. Sync is not a multi-user merge system. Browser storage remains available for offline edits. Back up before resolving conflicts.

## Workflow

1. Add clients and enter Pair Rate, Pair Comm, In/Out Rate, In/Out Comm, Share, reference information and opening balance.
2. Add a sheet, open its entry panel and select a client. Edit Jodi positions 01–100 and Haraf positions 101–120 directly, or enter digit groups with a value. Enter `00` to address position 100. Repeated digits such as `888` address 108, while `111` addresses 111. Other long numbers split into pairs, with a leading zero added to a final single digit. Save to sheets copies the current panel to selected open sheets.
3. Crossing / Laddi applies a range or combinations of two digit sets. Open Copy / Paste for multiline input, clipboard copy, Check and Apply. Examples include `27=10`, `01(20)`, `12 in 5` and `Total of (27=10) = 10`. Punctuation and symbols between a number and value are accepted, including `888-10`, `888+10`, `888/10`, `888:10` and `888×10`. These address position `108` with value 10. Save the panel to retain its values and action history. Open a saved client panel to edit it.
4. Master preview combines selected saved client panels. Its options expand Haraf, deduct commission or share, scale percentages, cut or hide values, and round values.
5. Declare a two digit result in Result Chart. The result record contains the totals, commissions, winning amounts, subtotal and final amount for each client. Undeclaring removes that result from the balance summary. Redeclaring recalculates from current panels and rates.
6. Account Report combines selected declared sheets and shows signed profit and loss by client. Ledger Report includes client balances and running entries. Manual ledger records use In as positive and Out as negative. CSV export and print are available in the report views.

## Calculation rules

The engine follows the supplied debug build's result routine. It calculates separate Jodi and Haraf commissions, multiplies the selected number values by the corresponding rates, subtracts both commissions and winning amounts from the saved total, then deducts Share as a percentage of the signed subtotal. Ledger result amounts truncate toward zero. The first Haraf lookup uses 120 for a zero tens digit, otherwise 110 plus the tens digit. The second uses 100 plus the units digit.

The example with `27=20`, `01=80`, `112=10`, `107=20`, rates 90 and 9, commissions 10% and 5%, and share 20% produces total 130, subtotal −1,951.5 and final −1,561.2.

## Limits

The workspace uses a shared MongoDB snapshot when sync is connected. It has no vendor login or expiry enforcement. The layout and shortcuts differ from NXC. Reference commission is stored but has no separate transfer in the traced result formula. The complete vendor paste grammar, multi-sheet save behavior, destructive reset and result reversal have not been matched. Existing entries made with the earlier HAMULAL MAHARAJ version remain in the raw reports and are not automatically converted into panels. The running Release build has not been compared end to end with the debug source.

Compact mode is enabled by default. Switch to Comfortable in the entry panel for larger cells. Open `comparison.html` for the side by side feature comparison. Offline examples cover selected rules and clipboard formats, and do not establish 99% parity.

Copy / Paste also carries the last value forward for numbers followed by a sign with no value. For example, `800-100 799- 700- 600- 788-50` assigns 100 to the first four numbers and 50 to 788. A missing value before any explicit value produces an error.

Keep backups. Browser storage can be cleared by browser settings or moving the files. Review calculation behavior with your own controlled examples before relying on balances.

## MTK tab

The MTK tab shares the HAMULAL MAHARAJ backup and browser storage. It includes market
entries, an individual record editor, pan cutting, results, member rates and
an administrator-gated clear action. Set the local administrator password
under MTK → Clear Data on first use. Keep a backup of your records.

In HAMULAL MAHARAJ Copy / Paste, three-digit patti lines such as `137=50`,
`112-30` and `888...75.` are routed to the MTK inbox when routing is enabled.
Choose a market in MTK, move the inbox rows to the current rows and save them.
Two-digit entries remain in the HAMULAL MAHARAJ panel. Disable routing when entering
legacy HAMULAL MAHARAJ Haraf position IDs such as `107=10`. MTK also has its own
Paste patti action.

SP, DP and TP classification uses the number of distinct digits. The supplied
220-position table is shown in its original order. MTK member rates are
stored without applying payout formulas. Percentage deduction defaults to
decimal rounding to two places. Legacy integer truncation is optional under
Clear Data. Pan Cutting uses local exact-amount filtering and classification.
Result related numbers are entered manually. Database-side expansion, result
lookup and full original application parity remain unverified. This integration
is a local browser application and uses browser storage, not SQLite.
