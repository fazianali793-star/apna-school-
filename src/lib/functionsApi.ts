import { FIREBASE_PROJECT_ID } from './firebase';

const FUNCTIONS_REGION = 'us-central1';

export function getHttpFunctionUrl(functionName: string, functionPath = ''): string {
  const isWorkersDomain =
    typeof window !== 'undefined' && window.location.hostname.endsWith('.workers.dev');
  const useFunctionsEmulator =
    import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true';

  if (!isWorkersDomain && !useFunctionsEmulator) return functionPath;
  if (useFunctionsEmulator) {
    return `http://127.0.0.1:5001/${FIREBASE_PROJECT_ID}/${FUNCTIONS_REGION}/${functionName}${functionPath}`;
  }
  return `https://${FUNCTIONS_REGION}-${FIREBASE_PROJECT_ID}.cloudfunctions.net/${functionName}${functionPath}`;
}
