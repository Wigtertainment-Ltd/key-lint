async function checkForAppUpdate({ autoUpdater, dialog, mainWindow, locale }) {
	autoUpdater.autoDownload = false;
	autoUpdater.autoInstallOnAppQuit = true;

	const update = await autoUpdater.checkForUpdates();
	if (!update?.isUpdateAvailable || mainWindow.isDestroyed()) return;

	const { version } = update.updateInfo;
	const german = locale.split('-')[0] === 'de';
	const { response } = await dialog.showMessageBox(mainWindow, {
		type: 'info',
		title: 'KeyLint',
		message: german ? `KeyLint ${version} ist verfügbar.` : `KeyLint ${version} is available.`,
		detail: german
			? 'Jetzt herunterladen, installieren und KeyLint neu starten? Mit „Später“ lädt KeyLint das Update im Hintergrund herunter und installiert es beim Beenden.'
			: 'Download, install and restart KeyLint now? Choose “Later” to download the update in the background and install it when you quit.',
		buttons: german ? ['Jetzt installieren', 'Später'] : ['Install now', 'Later'],
		defaultId: 1,
		cancelId: 1
	});

	if (mainWindow.isDestroyed()) return;
	if (response !== 0) {
		await autoUpdater.downloadUpdate();
		return;
	}

	mainWindow.setProgressBar(2);
	try {
		await autoUpdater.downloadUpdate();
	} catch (error) {
		if (!mainWindow.isDestroyed()) {
			await dialog.showMessageBox(mainWindow, {
				type: 'warning',
				title: 'KeyLint',
				message: german ? 'Der Download des Updates ist fehlgeschlagen.' : 'The update download failed.',
				detail: german ? 'KeyLint versucht es beim nächsten Start erneut.' : 'KeyLint will try again the next time it starts.'
			});
		}
		throw error;
	} finally {
		if (!mainWindow.isDestroyed()) mainWindow.setProgressBar(-1);
	}

	if (!mainWindow.isDestroyed()) autoUpdater.quitAndInstall();
}

module.exports = { checkForAppUpdate };
