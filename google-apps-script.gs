// В Apps Script откройте «Настройки проекта» → «Свойства скрипта» и добавьте:
// BACKEND_TOKEN = значение, которое вы получили вместе с обновлением приложения.
// Затем разверните новую версию веб-приложения с доступом «Все».

const FILE_ID = '1y0PDOugjoQd6qOg4zEqafVqvkN2GU3x5beYiRtWp4Gc';

function doGet() {
  return output({ ok: true, service: 'Мои замеры' });
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents || '{}');
    const expected = PropertiesService.getScriptProperties().getProperty('BACKEND_TOKEN');
    if (!expected || data.token !== expected) return output({ ok: false, error: 'Unauthorized' });
    const ss = SpreadsheetApp.openById(FILE_ID);
    const action = String(data.action || '');

    if (action === 'profile.save') upsert(ss, 'Пользователи', ['userId','Email','Имя','Роль','Дата регистрации'], data.user.id, [data.user.id,data.user.email,data.user.name,data.user.role,data.user.createdAt]);
    if (action === 'measurement.save') upsert(ss, 'Замеры', ['userId','ID','Дата','Вес','Талия','Бёдра','Грудь','Левая голень','Правая голень','Правая рука','Левая рука'], data.entry.id, [data.userId,data.entry.id,data.entry.date,data.entry.weight,data.entry.waist,data.entry.hips,data.entry.chest,data.entry.leftCalf,data.entry.rightCalf,data.entry.rightArm,data.entry.leftArm], 2);
    if (action === 'measurement.delete') removeById(ss, 'Замеры', data.id, 2);
    if (action === 'food.save') upsert(ss, 'Еда', ['userId','ID','Дата','Приём пищи','Название','Режим калорий','Ккал на 100 г','Вес порции, г','Ккал итого','Комментарий'], data.entry.id, [data.userId,data.entry.id,data.entry.date,data.entry.meal,data.entry.name,data.entry.mode,data.entry.kcalPer100,data.entry.grams,data.entry.calories,data.entry.comment], 2);
    if (action === 'food.delete') removeById(ss, 'Еда', data.id, 2);
    if (action === 'share.save') upsert(ss, 'Доступ', ['ID','userId владельца','Email тренера','userId тренера','Дата'], data.share.id, [data.share.id,data.share.ownerId,data.share.trainerEmail,data.share.trainerUserId || '',data.share.createdAt]);
    if (action === 'share.delete') removeById(ss, 'Доступ', data.id, 1);
    return output({ ok: true });
  } catch (error) { return output({ ok: false, error: String(error) }); }
}

function sheet(ss, name, headers) {
  let s = ss.getSheetByName(name);
  if (!s) s = ss.insertSheet(name);
  if (s.getLastRow() === 0) s.appendRow(headers);
  else {
    const current = s.getRange(1,1,1,Math.max(s.getLastColumn(),1)).getValues()[0];
    if (name === 'Замеры' && current[0] !== 'userId') s.insertColumnBefore(1);
    s.getRange(1,1,1,headers.length).setValues([headers]);
  }
  s.setFrozenRows(1);
  return s;
}

function upsert(ss, name, headers, id, row, idColumn) {
  const s = sheet(ss, name, headers), col = idColumn || 1;
  const last = s.getLastRow();
  if (last > 1) {
    const ids = s.getRange(2,col,last-1,1).getValues().flat().map(String);
    const index = ids.indexOf(String(id));
    if (index >= 0) { s.getRange(index+2,1,1,row.length).setValues([row]); return; }
  }
  s.appendRow(row);
}

function removeById(ss, name, id, idColumn) {
  const s = ss.getSheetByName(name); if (!s || s.getLastRow() < 2) return;
  const ids = s.getRange(2,idColumn,s.getLastRow()-1,1).getValues().flat().map(String);
  const index = ids.indexOf(String(id)); if (index >= 0) s.deleteRow(index+2);
}

function output(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
