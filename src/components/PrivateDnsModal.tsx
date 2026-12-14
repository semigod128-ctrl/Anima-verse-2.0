import React, { useState } from 'react';
import { X, Globe, Download, RotateCcw, Check } from 'lucide-react';
import {
  DNS_PRESETS,
  downloadCnameFile,
  isValidDnsHostname,
  isValidOptionalHttpUrl,
  resetPrivateDnsConfig,
  savePrivateDnsConfig,
  type PrivateDnsConfig,
  type PrivateDnsPreset,
} from '../lib/privateDns.ts';

interface PrivateDnsModalProps {
  config: PrivateDnsConfig;
  onChange: (next: PrivateDnsConfig) => void;
  onClose: () => void;
}

export const PrivateDnsModal: React.FC<PrivateDnsModalProps> = ({
  config,
  onChange,
  onClose,
}) => {
  const [preset, setPreset] = useState<PrivateDnsPreset>(config.preset);
  const [hostname, setHostname] = useState(config.hostname);
  const [resolverEndpoint, setResolverEndpoint] = useState(config.resolverEndpoint);
  const [mediaBaseUrl, setMediaBaseUrl] = useState(config.mediaBaseUrl);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const handlePresetChange = (nextPreset: PrivateDnsPreset) => {
    setPreset(nextPreset);
    setResolverEndpoint(DNS_PRESETS[nextPreset].resolver);
    if (!hostname.trim()) {
      setHostname(DNS_PRESETS[nextPreset].sampleHost);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSavedMsg('');

    const cleanHost = hostname.trim().toLowerCase();
    if (!isValidDnsHostname(cleanHost)) {
      setError('Enter a valid DNS hostname (for example: animeverse.yourdomain.com or animeverse.home.arpa).');
      return;
    }
    if (!resolverEndpoint.trim()) {
      setError('Enter a Private DNS resolver hostname or IP address.');
      return;
    }
    if (!isValidOptionalHttpUrl(mediaBaseUrl)) {
      setError('Private media stream base URL must start with https:// or http://.');
      return;
    }

    const updated: PrivateDnsConfig = {
      hostname: cleanHost,
      preset,
      resolverEndpoint: resolverEndpoint.trim(),
      mediaBaseUrl: mediaBaseUrl.trim().replace(/\/+$/, ''),
    };
    savePrivateDnsConfig(updated);
    onChange(updated);
    setSavedMsg('Private DNS settings updated.');
    setTimeout(() => setSavedMsg(''), 2600);
  };

  const handleReset = () => {
    const def = resetPrivateDnsConfig();
    setPreset(def.preset);
    setHostname(def.hostname);
    setResolverEndpoint(def.resolverEndpoint);
    setMediaBaseUrl(def.mediaBaseUrl);
    onChange(def);
    setError('');
    setSavedMsg('Restored default Private DNS configuration.');
    setTimeout(() => setSavedMsg(''), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-blue-500" />
            <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
              Private DNS &amp; Custom Domain
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Private DNS modal"
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4">
          {error && (
            <p className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs">
              {error}
            </p>
          )}
          {savedMsg && (
            <p className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" />
              <span>{savedMsg}</span>
            </p>
          )}

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Private DNS Profile
            </span>
            <select
              value={preset}
              onChange={(e) => handlePresetChange(e.target.value as PrivateDnsPreset)}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {(Object.entries(DNS_PRESETS) as [PrivateDnsPreset, { label: string }][]).map(
                ([key, info]) => (
                  <option key={key} value={key}>
                    {info.label}
                  </option>
                ),
              )}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Private DNS Hostname (for CNAME / GitHub Pages)
            </span>
            <input
              type="text"
              value={hostname}
              onChange={(e) => setHostname(e.target.value)}
              placeholder="animeverse.yourdomain.com"
              className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Private DNS Resolver (DoT / DoH / Local DNS)
            </span>
            <input
              type="text"
              value={resolverEndpoint}
              onChange={(e) => setResolverEndpoint(e.target.value)}
              placeholder="dns.adguard-dns.com"
              className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Optional Private Manga Archive Server URL
            </span>
            <input
              type="url"
              value={mediaBaseUrl}
              onChange={(e) => setMediaBaseUrl(e.target.value)}
              placeholder="https://manga.animeverse.home.arpa/library"
              className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </label>

          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1">
            <p className="font-semibold text-slate-800 dark:text-slate-200">DNS Record Guide</p>
            <p className="font-mono-nums">
              CNAME: {hostname.trim() || 'animeverse.yourdomain.com'} → &lt;username&gt;.github.io
            </p>
            <p className="font-mono-nums">Resolver: {resolverEndpoint.trim() || 'dns.adguard-dns.com'}</p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!isValidDnsHostname(hostname)) {
                    setError('Enter a valid hostname before exporting CNAME.');
                    return;
                  }
                  downloadCnameFile(hostname);
                }}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download CNAME</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
                title="Reset Private DNS"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Close
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
              >
                Save DNS
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
