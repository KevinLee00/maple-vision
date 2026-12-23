/**
 * OPTIONAL Google Sheets receiver.
 * Create a sheet, open Extensions -> Apps Script, paste this file,
 * set Script Properties SYNC_TOKEN to a long random secret,
 * deploy as Web App: execute as Me, access Anyone.
 * CAUTION: "Anyone" exposes an endpoint; possession of the token grants writes.
 * Consider CSV import instead if this exposure is unacceptable.
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const expected = PropertiesService.getScriptProperties().getProperty('SYNC_TOKEN');
    const request = JSON.parse((e.postData && e.postData.contents) || '{}');
    if (!expected || typeof request.token !== 'string' || request.token !== expected) throw new Error('Unauthorized');
    if (!Array.isArray(request.items) || request.items.length > 2000) throw new Error('Invalid inventory size');
    const rows = request.items.map(item => {
      const name = String(item.name || '').slice(0, 180);
      const qty = Number(item.qty);
      if (!name || !Number.isInteger(qty) || qty < 1 || qty > 999999) throw new Error('Invalid item');
      // Prevent spreadsheet formula injection.
      return [/^[=+\-@]/.test(name) ? "'" + name : name, qty, String(item.updatedAt || '')];
    });
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName('Inventory') || spreadsheet.insertSheet('Inventory');
    sheet.clearContents();
    sheet.getRange(1,1,1,3).setValues([['Item', 'Quantity', 'UpdatedAt']]);
    if(rows.length) sheet.getRange(2,1,rows.length,3).setValues(rows);
    return ContentService.createTextOutput(JSON.stringify({ok:true,count:rows.length})).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ok:false,error:String(err)})).setMimeType(ContentService.MimeType.JSON);
  } finally { lock.releaseLock(); }
}
