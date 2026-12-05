import type { MigrationErrorCategory, MigrationErrorInfo } from './types';

export function createMigrationError(
  category: MigrationErrorCategory,
  code: string,
  messageTh: string,
  retryable: boolean,
): MigrationErrorInfo {
  return {
    category,
    code,
    messageTh,
    retryable,
  };
}

export function isMigrationErrorInfo(
  value: unknown,
): value is MigrationErrorInfo {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Partial<MigrationErrorInfo>;
  return (
    typeof candidate.category === 'string' &&
    typeof candidate.code === 'string' &&
    typeof candidate.messageTh === 'string' &&
    typeof candidate.retryable === 'boolean'
  );
}

function extractErrorCode(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
  ) {
    return (error as { code: string }).code.toLowerCase();
  }

  if (error instanceof Error) {
    const match = /\b((?:firestore|auth|migration)\/[a-z0-9-]+|permission-denied|unauthenticated|unavailable|deadline-exceeded|resource-exhausted)\b/i.exec(
      error.message,
    );
    if (match) {
      return match[1].toLowerCase();
    }
  }

  return 'migration/unknown';
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export function mapMigrationError(error: unknown): MigrationErrorInfo {
  if (isMigrationErrorInfo(error)) {
    return error;
  }

  const code = extractErrorCode(error);

  if (code === 'firestore/unconfigured') {
    return createMigrationError(
      'unconfigured',
      code,
      'ยังไม่สามารถเชื่อมต่อบริการฐานข้อมูลคลาวด์ได้ กรุณาตรวจสอบการตั้งค่า Firebase',
      false,
    );
  }

  if (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied'
  ) {
    return createMigrationError(
      'permission_denied',
      code,
      'ไม่มีสิทธิ์เข้าถึงข้อมูลบน Firestore สำหรับบัญชีนี้ กรุณาตรวจสอบ Firestore Security Rules ให้ตรงกับ /users/{uid}/...',
      false,
    );
  }

  if (
    code === 'unauthenticated' ||
    code === 'firestore/unauthenticated' ||
    code === 'auth/user-token-expired' ||
    code === 'auth/id-token-expired' ||
    code === 'auth/invalid-user-token' ||
    code === 'auth/requires-recent-login' ||
    code === 'auth/signed-out-during-migration'
  ) {
    return createMigrationError(
      'unauthenticated',
      code,
      'สถานะการเข้าสู่ระบบหมดอายุหรือออกจากระบบระหว่างดำเนินการ กรุณาเข้าสู่ระบบ Google อีกครั้งแล้วดำเนินการต่อ (ข้อมูลในเครื่องยังอยู่ครบถ้วน)',
      false,
    );
  }

  if (code === 'auth/uid-mismatch') {
    return createMigrationError(
      'auth_changed',
      code,
      'บัญชีผู้ใช้ที่เข้าสู่ระบบเปลี่ยนไประหว่างดำเนินการ ระบบหยุดการย้ายข้อมูลทันทีเพื่อป้องกันข้อมูลปะปนข้ามบัญชี',
      false,
    );
  }

  if (
    code === 'resource-exhausted' ||
    code === 'firestore/resource-exhausted'
  ) {
    return createMigrationError(
      'quota_exceeded',
      code,
      'ระบบคลาวด์จำกัดปริมาณการใช้งานชั่วคราว (Quota Exceeded) กรุณารอสักครู่แล้วกดดำเนินการต่อ',
      true,
    );
  }

  if (
    code === 'unavailable' ||
    code === 'firestore/unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'firestore/deadline-exceeded' ||
    code === 'aborted' ||
    code === 'cancelled' ||
    code === 'auth/network-request-failed' ||
    code === 'auth/timeout' ||
    isBrowserOffline()
  ) {
    return createMigrationError(
      'network',
      code,
      'การเชื่อมต่อเครือข่ายขัดข้องระหว่างดำเนินการ ข้อมูลในเครื่องของคุณยังปลอดภัย สามารถกดดำเนินการต่อเมื่อกลับมาออนไลน์ได้',
      true,
    );
  }

  return createMigrationError(
    'unknown',
    code,
    'เกิดข้อผิดพลาดระหว่างการย้ายข้อมูลขึ้นคลาวด์ ข้อมูลในเครื่องของคุณยังคงอยู่ครบถ้วน กรุณาลองใหม่อีกครั้ง',
    true,
  );
}
