import { appConfig, MIN_PASSWORD_LENGTH } from '@/config/app.config';
import { SignupData, ValidationResult } from '../types/signupTypes';

export function parseAuthFormData(formData: FormData): SignupData {
  function text(field: string) {
    const value = formData.get(field);
    return typeof value === 'string' ? value : undefined;
  }

  return {
    name: text('name'),
    email: text('email'),
    password: text('password')
  };
};

export function validateAuthData(
  data: SignupData,
  mode: 'signup' | 'login' = 'signup'
): ValidationResult {
  const { email, password } = data;

  if (!email) {
    return {
      success: false,
      error: appConfig.ERRORS.SIGN_UP.EMAIL_REQUIRED
    };
  }

  if (email.length > 254 || !appConfig.AUTH.EMAIL_REGEX.test(email)) {
    return {
      success: false,
      error: appConfig.ERRORS.SIGN_UP.EMAIL_INVALID
    };
  }

  if (data.name && data.name.length > 100) {
    return { success: false, error: appConfig.ERRORS.SIGN_UP.NAME_TOO_LONG };
  }

  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    return {
      success: false,
      error: appConfig.ERRORS.SIGN_UP.PASSWORD_TOO_SHORT
    };
  }

  // bcrypt uses only the first 72 bytes. Keep older long passwords usable at login.
  if (Buffer.byteLength(password, 'utf8') > (mode === 'signup' ? 72 : 1024)) {
    return { success: false, error: appConfig.ERRORS.SIGN_UP.PASSWORD_TOO_LONG };
  }

  return {
    success: true,
    data: {
      name: data.name,
      email,
      password
    }
  };
}
