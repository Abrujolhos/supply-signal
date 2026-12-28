# Troubleshooting

| Symptom | Cause and fix |
|---|---|
| 404 requests for `__next.*.__PAGE__.txt` on a Windows build | Next.js 16 export names them differently on Windows. `scripts/fix-export.mjs` runs after build. |
| `npm run preview` says no build | Run `npm run build`. |
| Desktop icon says port 4173 is being used | Close the program that holds the port. |
| Desktop icon shows an old version | Close the window and run `npm run build`. |
| Browser tests run old code | A preview server is already on port 4173 and is reused. Stop it. |
| Old data appears | Data is kept in the browser. Use "New analysis". |
| No findings | Consumer feedback is required. A product needs about 12 comments in the last three months and 12 before for a trend to be tested. |
| A file is rejected | Read: Excel, CSV, TSV, ODS, PDF and Word (.docx). Old .doc files: save as .docx. |
| A PDF has no readable text | It is a scan (a picture). Export the data as a table or a text PDF. |
| A PDF or Word file "has no table" | Press "Read it with AI" (needs a model), or put the data in a table with date, product and comment. |
| Columns of a PDF look mixed | Check the preview in the Data Room; an Excel or CSV export of the same data is more reliable. |
| Install fails on `xlsx` | `cdn.sheetjs.com` must be reachable. |
| Build fails on Windows with "Error occurred prerendering page /_global-error" and "Cannot read properties of null (reading 'useContext')" | The terminal's path to the project uses a different letter case from the folder on disk (for example `C:\Projects` when the folder is `C:\projects`), so two copies of React are loaded. Open the terminal in the folder with the exact case and build again. |
| The app has the wrong name or colour | It comes from `branding.json` and is read at build time: run `npm run build` again. |
