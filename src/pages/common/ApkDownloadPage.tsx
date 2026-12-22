import React, { useEffect, useState } from 'react';
import { AlertCircle, Check, Copy, Download, ExternalLink, ShieldCheck, Smartphone } from 'lucide-react';
import { ApnaSchoolLogo } from '../../components/ApnaSchoolLogo';
import {
  formatFileSize,
  formatReleaseDate,
  getApkDownloadApiUrl,
  getApkReleaseApiUrl,
  type PublicApkRelease,
} from '../../lib/apkDistribution';
import { BUTTON_VARIANTS, SURFACES } from '../../theme/designTokens';

export const ApkDownloadPage: React.FC = () => {
  const [release, setRelease] = useState<PublicApkRelease | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const requestedRelease = new URLSearchParams(window.location.search).get('release') || undefined;
    document.title = 'Download ApnaSchool for Android';
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (description) {
      description.content = 'Download the official ApnaSchool Android app and view verified release information.';
    }

    void fetch(getApkReleaseApiUrl(requestedRelease), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then(async (response) => {
        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          throw new Error('The APK release API returned a non-JSON response. Check the hosting API route.');
        }
        const data = (await response.json()) as PublicApkRelease | { error?: string };
        if (!response.ok) {
          throw new Error('error' in data && data.error ? data.error : 'The download page could not load an APK release.');
        }
        if (!('releaseId' in data) || !data.releaseId || !data.sha256) {
          throw new Error('The published APK release information is incomplete.');
        }
        if (active) setRelease(data);
      })
      .catch((reason: unknown) => {
        if (!active || (reason instanceof Error && reason.name === 'AbortError')) return;
        setError(reason instanceof Error ? reason.message : 'The download page could not load an APK release.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const handleCopyChecksum = async () => {
    if (!release) return;
    try {
      await navigator.clipboard.writeText(release.sha256);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch (reason) {
      setError(reason instanceof Error ? `Could not copy the checksum: ${reason.message}` : 'Could not copy the checksum.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] px-4 py-8 text-[#0F2A44] sm:px-6 sm:py-12">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-4">
        <ApnaSchoolLogo size="sm" variant="circle" layout="horizontal" />
        <span className="hidden items-center gap-1.5 text-xs font-medium text-[#475569] sm:inline-flex">
          <ShieldCheck className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          Official Android download
        </span>
      </header>

      <main className="mx-auto mt-8 max-w-5xl space-y-5 sm:mt-12">
        {release?.wasUnavailable && (
          <div role="status" className="flex items-start gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-sm text-[#92400E]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>This release is no longer available. We’ve opened the latest published ApnaSchool version instead.</p>
          </div>
        )}

        <section className={`${SURFACES.card} overflow-hidden`}>
          <div className="grid gap-8 p-6 sm:p-9 lg:grid-cols-[1fr_260px] lg:items-center lg:p-12">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#2563EB]">ApnaSchool for Android</p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#0F2A44] sm:text-4xl">
                School life, in one app.
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-[#475569] sm:text-base">
                Download the official ApnaSchool Android application from this verified release page.
              </p>

              {loading ? (
                <p className="mt-7 text-sm text-[#64748B]" role="status">Loading current version…</p>
              ) : error ? (
                <div role="alert" className="mt-7 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
                  {error}
                </div>
              ) : release ? (
                <>
                  <div className="mt-7 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="text-2xl font-semibold text-[#0F2A44]">Version {release.versionName}</span>
                    <span className="font-mono text-xs text-[#64748B]">code {release.versionCode}</span>
                  </div>
                  <div className="mt-2 text-sm text-[#64748B]">
                    {formatFileSize(release.sizeBytes)} <span aria-hidden="true">·</span> Released {formatReleaseDate(release.publishedAt)}
                  </div>
                  <a
                    className={`${BUTTON_VARIANTS.primary} mt-6 w-full sm:w-auto`}
                    href={getApkDownloadApiUrl(release.releaseId)}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Download APK</span>
                  </a>
                  <p className="mt-3 text-xs leading-5 text-[#64748B]">
                    Android may ask you to allow this browser to install apps. Only continue if the file is from this official page.
                  </p>
                </>
              ) : null}
            </div>

            <div className="flex justify-center lg:justify-end">
              <div className="flex h-44 w-44 items-center justify-center rounded-[2rem] bg-[#EFF6FF] text-[#2563EB] sm:h-52 sm:w-52">
                <div className="flex h-32 w-32 items-center justify-center rounded-[1.65rem] bg-white shadow-sm sm:h-36 sm:w-36">
                  <ApnaSchoolLogo size="lg" variant="open" showText={false} />
                </div>
              </div>
            </div>
          </div>
        </section>

        {release && !loading && !error && (
          <>
            <section className={`${SURFACES.card} p-6 sm:p-8`}>
              <div className="grid gap-6 sm:grid-cols-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#0F2A44]">Release notes</h2>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#475569]">
                    {release.releaseNotes || 'Release notes were not provided for this version.'}
                  </p>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold text-[#0F2A44]">SHA-256 checksum</h2>
                    <button
                      type="button"
                      onClick={() => void handleCopyChecksum()}
                      className={`${BUTTON_VARIANTS.ghost} min-h-9`}
                    >
                      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <p className="mt-2 break-all rounded-lg bg-[#F6F8FB] p-3 font-mono text-xs leading-5 text-[#475569]">
                    {release.sha256}
                  </p>
                </div>
              </div>
            </section>

            <section className={`${SURFACES.card} p-6 sm:p-8`}>
              <div className="flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[#0F2A44]">Install the Android app</h2>
              </div>
              <ol className="mt-4 grid gap-3 text-sm leading-6 text-[#475569] sm:grid-cols-3">
                <li className="rounded-lg bg-[#F6F8FB] p-4">
                  <span className="font-semibold text-[#0F2A44]">1. Download</span>
                  <p className="mt-1">Tap Download APK and wait for the file to finish downloading.</p>
                </li>
                <li className="rounded-lg bg-[#F6F8FB] p-4">
                  <span className="font-semibold text-[#0F2A44]">2. Open the file</span>
                  <p className="mt-1">Open the APK from your browser’s download notification or Downloads folder.</p>
                </li>
                <li className="rounded-lg bg-[#F6F8FB] p-4">
                  <span className="font-semibold text-[#0F2A44]">3. Install</span>
                  <p className="mt-1">If asked, allow installs for this browser in Android Settings, then return to finish installation.</p>
                </li>
              </ol>
              <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-[#64748B]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
                <span>For safety, verify the downloaded file’s SHA-256 checksum before installing when your device or support team provides a verification tool.</span>
              </p>
            </section>
          </>
        )}

        <footer className="flex flex-col gap-3 px-1 pb-4 text-xs text-[#64748B] sm:flex-row sm:items-center sm:justify-between">
          <span>ApnaSchool · Official Android app</span>
          {release?.supportEmail && (
            <a className="inline-flex min-h-10 items-center gap-1.5 font-medium text-[#1D4ED8] hover:text-[#0F2A44]" href={`mailto:${release.supportEmail}`}>
              Contact support <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </footer>
      </main>
    </div>
  );
};
