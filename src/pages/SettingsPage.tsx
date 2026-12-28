import React, { useRef, useState } from 'react';
import { Coffee, Download, FileSpreadsheet, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { BackupDialog } from '@/components/backup/BackupDialog';
import { attacksToCsv, downloadFile, timestampedName } from '@/lib/export';
import { decryptBackup, encryptBackup, isEncryptedBackup, WrongPassphraseError } from '@/lib/crypto';
import { KOFI_URL } from '@/lib/donate';
import { BackupWriteError, buildBackup, parseBackup } from '@/lib/storage';
import { useApp } from '@/store/app-store';
import { APP_VERSION } from '@/lib/version';

function Row({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b py-3.5 last:border-0">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="surface p-4 sm:p-5">
      <h2 className="mb-1 text-sm font-medium">{title}</h2>
      <div>{children}</div>
    </section>
  );
}

export default function SettingsPage() {
  const { t, data, attacks, settings, lang, updateSettings, importAttacks, clearAttacks } = useApp();
  const fileInput = useRef<HTMLInputElement>(null);
  const readGeneration = useRef(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearError, setClearError] = useState(false);
  const [backupMode, setBackupMode] = useState<'create' | 'restore' | null>(null);
  /** Holds an encrypted file until the passphrase has been entered. */
  const [pendingCipher, setPendingCipher] = useState<string | null>(null);
  // Retain a failed plaintext import only in memory until retry/cancel.
  const [pendingPlain, setPendingPlain] = useState<string | null>(null);

  const exportJson = () => {
    if (!attacks.length) {
      toast.error(t('toast.noData'));
      return;
    }
    downloadFile(
      JSON.stringify(buildBackup(data), null, 2),
      timestampedName('schmerzverlauf-backup', 'json'),
      'application/json',
    );
    updateSettings({ lastBackupAt: new Date().toISOString() });
    toast.success(t('toast.exported'));
  };

  const exportCsv = () => {
    if (!attacks.length) {
      toast.error(t('toast.noData'));
      return;
    }
    downloadFile(attacksToCsv(attacks, lang), timestampedName('schmerzverlauf-export', 'csv'), 'text/csv;charset=utf-8');
    toast.success(t('toast.csvExported'));
  };

  const applyBackupText = (text: string) => {
    const parsed = parseBackup(text);
    const count = importAttacks(parsed.attacks, parsed.settings);
    toast.success(t('toast.imported', count));
  };

  const tryPlainBackup = (text: string) => {
    try {
      applyBackupText(text);
      setPendingPlain(null);
    } catch (error) {
      if (error instanceof BackupWriteError) {
        setPendingPlain(text);
        toast.error(t('toast.importSaveFailed'), { duration: 10_000 });
      } else {
        setPendingPlain(null);
        toast.error(t('toast.importFailed'));
      }
    }
  };

  const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const generation = ++readGeneration.current;
    setPendingPlain(null);
    setPendingCipher(null);
    const reader = new FileReader();
    reader.onerror = () => {
      if (generation === readGeneration.current) toast.error(t('toast.importFailed'));
    };
    reader.onload = () => {
      if (generation !== readGeneration.current) return;
      const text = String(reader.result);
      // Encrypted files need the passphrase first; plain ones go straight in.
      if (isEncryptedBackup(text)) {
        setPendingCipher(text);
        setBackupMode('restore');
        return;
      }
      tryPlainBackup(text);
    };
    reader.readAsText(file);
  };

  const createEncryptedBackup = async (passphrase: string) => {
    if (!attacks.length) throw new Error(t('toast.noData'));
    const payload = await encryptBackup(JSON.stringify(buildBackup(data)), passphrase);
    downloadFile(payload, timestampedName('schmerzverlauf-backup', 'schmerzverlauf'), 'application/json');
    updateSettings({ lastBackupAt: new Date().toISOString() });
    toast.success(t('backup.created'));
  };

  const restoreEncryptedBackup = async (passphrase: string) => {
    if (!pendingCipher) return;
    try {
      const plain = await decryptBackup(pendingCipher, passphrase);
      applyBackupText(plain);
      setPendingCipher(null);
    } catch (error) {
      if (error instanceof WrongPassphraseError) throw new Error(t('backup.wrongPassphrase'));
      if (error instanceof BackupWriteError) throw new Error(t('toast.importSaveFailed'));
      throw new Error(t('toast.importFailed'));
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{t('settings.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('settings.subtitle')}</p>
      </header>

      <Card title={t('settings.title')}>
        <Row title={t('settings.language')}>
          <Select
            value={settings.language}
            onValueChange={(value) => updateSettings({ language: value as 'de' | 'en' })}
          >
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="de">Deutsch</SelectItem>
              <SelectItem value="en">English</SelectItem>
            </SelectContent>
          </Select>
        </Row>
        <Row title={t('settings.theme')}>
          <Select
            value={settings.theme}
            onValueChange={(value) => updateSettings({ theme: value as 'light' | 'dark' | 'system' })}
          >
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="system">{t('settings.theme.system')}</SelectItem>
              <SelectItem value="light">{t('settings.theme.light')}</SelectItem>
              <SelectItem value="dark">{t('settings.theme.dark')}</SelectItem>
            </SelectContent>
          </Select>
        </Row>
        <Row title={t('settings.cycle')} hint={t('settings.cycleHint')}>
          <Switch
            checked={settings.trackCycle}
            onCheckedChange={(checked) => updateSettings({ trackCycle: checked })}
          />
        </Row>
        <Row title={t('settings.reminder')} hint={t('settings.reminderHint')}>
          <div className="flex items-center gap-2">
            <Input
              type="time"
              value={settings.reminderTime}
              onChange={(event) => updateSettings({ reminderTime: event.target.value })}
              className="w-[110px]"
              disabled={!settings.reminderEnabled}
            />
            <Switch
              checked={settings.reminderEnabled}
              onCheckedChange={async (checked) => {
                if (checked && 'Notification' in window && Notification.permission === 'default') {
                  await Notification.requestPermission();
                }
                updateSettings({ reminderEnabled: checked });
              }}
            />
          </div>
        </Row>
      </Card>

      <Card title={t('settings.profile')}>
        <Row title={t('settings.patientName')}>
          <Input
            value={settings.patientName ?? ''}
            onChange={(event) => updateSettings({ patientName: event.target.value })}
            className="w-[200px]"
            autoComplete="name"
          />
        </Row>
        <Row title={t('settings.patientBirth')}>
          <Input
            type="date"
            value={settings.patientBirthDate ?? ''}
            onChange={(event) => updateSettings({ patientBirthDate: event.target.value })}
            className="w-[170px]"
          />
        </Row>
      </Card>

      <Card title={t('settings.history')}>
        <p className="pb-1 pt-1 text-xs text-muted-foreground">{t('settings.historyHint')}</p>
        {(
          [
            ['historySince', 'settings.historySince'],
            ['historyConditions', 'settings.historyConditions'],
            ['historyPreventive', 'settings.historyPreventive'],
            ['historyWork', 'settings.historyWork'],
            ['historyFamily', 'settings.historyFamily'],
          ] as const
        ).map(([field, labelKey]) => (
          <Row key={field} title={t(labelKey)}>
            <Input
              value={settings[field] ?? ''}
              onChange={(event) => updateSettings({ [field]: event.target.value })}
              className="w-[220px]"
            />
          </Row>
        ))}
      </Card>

      <Card title={t('settings.data')}>
        <Row title={t('backup.encrypted')} hint={t('backup.encryptedHint')}>
          <Button size="sm" className="gap-1.5" onClick={() => setBackupMode('create')}>
            <ShieldCheck className="h-4 w-4" />
            {t('backup.create')}
          </Button>
        </Row>
        <Row title={t('settings.exportJson')} hint={t('settings.exportJsonHint')}>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={exportJson}>
            <Download className="h-4 w-4" />
            {t('action.export')}
          </Button>
        </Row>
        <Row title={t('settings.importJson')} hint={t('settings.importJsonHint')}>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => fileInput.current?.click()}>
            <Upload className="h-4 w-4" />
            {t('action.import')}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json,.schmerzverlauf,.kopfweh"
            className="hidden"
            onChange={handleImport}
          />
          {pendingPlain !== null && (
            <div className="space-y-2 pb-3 text-sm" role="alert">
              <p className="text-destructive">{t('toast.importSaveFailed')}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => tryPlainBackup(pendingPlain)}>{t('backup.retryImport')}</Button>
                <Button variant="ghost" size="sm" onClick={() => setPendingPlain(null)}>{t('action.cancel')}</Button>
              </div>
            </div>
          )}
        </Row>
        <Row title={t('settings.exportCsv')} hint={t('settings.exportCsvHint')}>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={exportCsv}>
            <FileSpreadsheet className="h-4 w-4" />
            {t('action.export')}
          </Button>
        </Row>
        <Row title={t('settings.danger')} hint={t('settings.dangerHint')}>
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-destructive hover:text-destructive"
            onClick={() => { setClearError(false); setConfirmClear(true); }}
          >
            <Trash2 className="h-4 w-4" />
            {t('action.delete')}
          </Button>
        </Row>
      </Card>

      <Card title={t('donate.title')}>
        <div className="space-y-3 pt-2">
          <p className="text-sm text-muted-foreground">{t('donate.hint')}</p>
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <a href={KOFI_URL} target="_blank" rel="noopener noreferrer">
              <Coffee className="h-4 w-4" />
              {t('donate.short')}
            </a>
          </Button>
        </div>
      </Card>

      <Card title={t('settings.about')}>
        <p className="py-2 text-sm text-muted-foreground">{t('settings.privacyNote')}</p>
        <p className="text-xs text-muted-foreground">
          {t('settings.version')} {APP_VERSION} · {attacks.length} {t('common.entries')} ·{' '}
          {settings.lastBackupAt
            ? t('backup.lastAt', new Date(settings.lastBackupAt).toLocaleDateString(lang))
            : t('backup.never')}
        </p>
      </Card>

      <BackupDialog
        open={backupMode !== null}
        mode={backupMode ?? 'create'}
        onOpenChange={(next) => {
          if (!next) {
            setBackupMode(null);
            setPendingCipher(null);
          }
        }}
        onSubmit={backupMode === 'restore' ? restoreEncryptedBackup : createEncryptedBackup}
      />

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('settings.dangerConfirm')}</AlertDialogTitle>
            <AlertDialogDescription>{t('settings.dangerConfirmBody')}</AlertDialogDescription>
          </AlertDialogHeader>
          {clearError && <p role="alert" className="text-sm text-destructive">{t('toast.saveFailed')}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel>{t('action.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                if (!clearAttacks()) { event.preventDefault(); setClearError(true); return; }
                setClearError(false);
                setConfirmClear(false);
                toast.success(t('toast.cleared'));
              }}
            >
              {t('action.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
