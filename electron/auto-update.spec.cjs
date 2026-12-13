const assert = require('node:assert/strict');
const test = require('node:test');
const { checkForAppUpdate } = require('./auto-update');

function createHarness(t, response) {
	const update = { isUpdateAvailable: true, updateInfo: { version: '1.7.0' }, downloadPromise: null };
	const autoUpdater = {
		checkForUpdates: t.mock.fn(async () => update),
		downloadUpdate: t.mock.fn(async () => []),
		quitAndInstall: t.mock.fn()
	};
	const dialog = { showMessageBox: t.mock.fn(async () => ({ response })) };
	const mainWindow = { isDestroyed: () => false, setProgressBar: t.mock.fn() };
	const check = (locale = 'de-DE') => checkForAppUpdate({ autoUpdater, dialog, mainWindow, locale });
	return { check, autoUpdater, dialog, mainWindow };
}

test('prompts before downloading and only restarts after the download completes', async (t) => {
	const { check, autoUpdater, dialog, mainWindow } = createHarness(t, 0);
	const choice = Promise.withResolvers();
	const download = Promise.withResolvers();
	dialog.showMessageBox.mock.mockImplementation(() => choice.promise);
	autoUpdater.downloadUpdate.mock.mockImplementation(() => download.promise);
	const pending = check();
	await Promise.resolve();
	assert.equal(autoUpdater.checkForUpdates.mock.callCount(), 1);
	assert.equal(autoUpdater.autoDownload, false);
	assert.equal(autoUpdater.downloadUpdate.mock.callCount(), 0);
	assert.equal(dialog.showMessageBox.mock.callCount(), 1);
	const [parent, options] = dialog.showMessageBox.mock.calls[0].arguments;
	assert.equal(parent, mainWindow);
	assert.equal(options.message, 'KeyLint 1.7.0 ist verfügbar.');
	assert.deepEqual(options.buttons, ['Jetzt installieren', 'Später']);

	choice.resolve({ response: 0 });
	await Promise.resolve();
	assert.equal(autoUpdater.downloadUpdate.mock.callCount(), 1);
	assert.equal(autoUpdater.quitAndInstall.mock.callCount(), 0);

	download.resolve([]);
	await pending;
	assert.deepEqual(mainWindow.setProgressBar.mock.calls.map(call => call.arguments[0]), [2, -1]);
	assert.equal(autoUpdater.quitAndInstall.mock.callCount(), 1);
});

test('Later and dismissing the prompt keep the update scheduled for quit', async (t) => {
	const { check, autoUpdater, dialog } = createHarness(t, 1);
	await check('en-US');
	const [, options] = dialog.showMessageBox.mock.calls[0].arguments;
	assert.deepEqual(options.buttons, ['Install now', 'Later']);
	assert.equal(options.defaultId, 1);
	assert.equal(options.cancelId, 1);
	assert.equal(autoUpdater.autoInstallOnAppQuit, true);
	assert.equal(autoUpdater.downloadUpdate.mock.callCount(), 1);
	assert.equal(autoUpdater.quitAndInstall.mock.callCount(), 0);
});

test('does not prompt when the app is up to date', async (t) => {
	const { check, autoUpdater, dialog } = createHarness(t);
	autoUpdater.checkForUpdates.mock.mockImplementation(async () => ({ isUpdateAvailable: false }));
	await check();
	assert.equal(dialog.showMessageBox.mock.callCount(), 0);
	assert.equal(autoUpdater.downloadUpdate.mock.callCount(), 0);
	assert.equal(autoUpdater.quitAndInstall.mock.callCount(), 0);
});

test('reports a failed immediate download without restarting', async (t) => {
	const { check, autoUpdater, dialog } = createHarness(t, 0);
	const error = new Error('offline');
	autoUpdater.downloadUpdate.mock.mockImplementation(async () => { throw error; });
	await assert.rejects(check(), error);
	assert.equal(dialog.showMessageBox.mock.calls[1].arguments[1].type, 'warning');
	assert.equal(autoUpdater.quitAndInstall.mock.callCount(), 0);
});

test('skips the prompt if the window closed during the update check', async (t) => {
	const { check, mainWindow, dialog, autoUpdater } = createHarness(t, 0);
	mainWindow.isDestroyed = () => true;
	await check();
	assert.equal(dialog.showMessageBox.mock.callCount(), 0);
	assert.equal(autoUpdater.downloadUpdate.mock.callCount(), 0);
	assert.equal(autoUpdater.quitAndInstall.mock.callCount(), 0);
});

test('does not restart a closed window after downloading', async (t) => {
	const { check, mainWindow, autoUpdater } = createHarness(t, 0);
	autoUpdater.downloadUpdate.mock.mockImplementation(async () => {
		mainWindow.isDestroyed = () => true;
	});
	await check();
	assert.equal(autoUpdater.quitAndInstall.mock.callCount(), 0);
});
