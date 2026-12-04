import { app, safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

interface SecretsDiskFormat {
  version: 1;
  encrypted: Record<string, string>;
}

export class DesktopStore {
  private getBaseDir(): string {
    const dir = path.join(app.getPath('userData'), 'vidus3-free');
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    return dir;
  }

  private getConfigPath(): string {
    return path.join(this.getBaseDir(), 'studio-config.json');
  }

  private getSecretsPath(): string {
    return path.join(this.getBaseDir(), 'secrets.vault.json');
  }

  readConfig<T>(): T | null {
    const file = this.getConfigPath();
    if (!fs.existsSync(file)) return null;
    try {
      const raw = fs.readFileSync(file, 'utf8');
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  writeConfig(data: unknown): void {
    const file = this.getConfigPath();
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
  }

  private readSecretsVault(): SecretsDiskFormat {
    const file = this.getSecretsPath();
    if (!fs.existsSync(file)) {
      return { version: 1, encrypted: {} };
    }
    try {
      const raw = fs.readFileSync(file, 'utf8');
      const parsed = JSON.parse(raw) as Partial<SecretsDiskFormat>;
      return { version: 1, encrypted: parsed.encrypted ?? {} };
    } catch {
      return { version: 1, encrypted: {} };
    }
  }

  private writeSecretsVault(vault: SecretsDiskFormat): void {
    const file = this.getSecretsPath();
    fs.writeFileSync(file, JSON.stringify(vault, null, 2), 'utf8');
  }

  saveSecret(key: string, plainValue: string): void {
    const vault = this.readSecretsVault();
    if (!plainValue) {
      delete vault.encrypted[key];
      this.writeSecretsVault(vault);
      return;
    }
    if (safeStorage.isEncryptionAvailable()) {
      const buf = safeStorage.encryptString(plainValue);
      vault.encrypted[key] = `enc:${buf.toString('base64')}`;
    } else {
      vault.encrypted[key] = `b64:${Buffer.from(plainValue, 'utf8').toString('base64')}`;
    }
    this.writeSecretsVault(vault);
  }

  readSecret(key: string): string {
    const vault = this.readSecretsVault();
    const raw = vault.encrypted[key];
    if (!raw) return '';
    try {
      if (raw.startsWith('enc:') && safeStorage.isEncryptionAvailable()) {
        return safeStorage.decryptString(Buffer.from(raw.slice(4), 'base64'));
      }
      if (raw.startsWith('b64:')) {
        return Buffer.from(raw.slice(4), 'base64').toString('utf8');
      }
      return '';
    } catch {
      return '';
    }
  }
}