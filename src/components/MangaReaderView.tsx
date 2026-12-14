import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Columns2,
  AlignVerticalJustifyStart,
  FileText,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Bookmark,
  Check,
  Download,
  Upload,
  Globe,
  RotateCcw,
  SlidersHorizontal,
  X,
  Eye,
  EyeOff,
  Keyboard,
} from 'lucide-react';
import type {
  AnimeMedia,
  MangaDirection,
  MangaLanguage,
  MangaPaperTheme,
  MangaReaderPrefs,
  MangaReadingMode,
  WatchlistEntry,
} from '../types/index.ts';
import { cleanSynopsis, getDisplayTitle } from '../lib/anilist.ts';
import { ASSETS } from '../lib/assets.ts';

interface MangaReaderViewProps {
  media: AnimeMedia;
  trackedEntry?: WatchlistEntry;
  privateMediaBaseUrl?: string;
  onMarkChapterRead: (media: AnimeMedia, chapter: number) => Promise<void>;
  onBack: () => void;
  onOpenDetail: (media: AnimeMedia) => void;
}

interface MangaPageData {
  pageNumber: number;
  title: string;
  sceneLabel: string;
  sfx: string;
  narration: string;
  bubbles: { speaker: string; text: string; side: 'left' | 'right' }[];
  customImageUrl?: string;
  layoutVariant: 'splash' | 'three-panel' | 'action-grid' | 'dialogue-focus' | 'dramatic-split' | 'cliffhanger';
}

const READER_PREFS_KEY = 'animeverse_manga_reader_prefs_v1';
const BOOKMARKS_KEY = 'animeverse_manga_bookmarks_v1';
const PAGE_PROGRESS_KEY = 'animeverse_manga_page_progress_v1';

function loadSavedPage(mediaId: number, chapter: number): number {
  try {
    const raw = localStorage.getItem(PAGE_PROGRESS_KEY);
    if (!raw) return 1;
    const map = JSON.parse(raw) as Record<string, number>;
    const saved = map[`${mediaId}_${chapter}`];
    return typeof saved === 'number' && saved >= 1 ? saved : 1;
  } catch {
    return 1;
  }
}

function savePageProgress(mediaId: number, chapter: number, page: number): void {
  try {
    const raw = localStorage.getItem(PAGE_PROGRESS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    map[`${mediaId}_${chapter}`] = page;
    const keys = Object.keys(map);
    if (keys.length > 150) {
      delete map[keys[0]];
    }
    localStorage.setItem(PAGE_PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export const DEFAULT_READER_PREFS: MangaReaderPrefs = {
  mode: 'single',
  direction: 'rtl',
  paper: 'midnight',
  language: 'EN',
  zoom: 100,
};

export function loadMangaReaderPrefs(): MangaReaderPrefs {
  try {
    const raw = localStorage.getItem(READER_PREFS_KEY);
    if (!raw) return DEFAULT_READER_PREFS;
    const parsed = JSON.parse(raw) as Partial<MangaReaderPrefs>;
    return {
      mode: parsed.mode === 'vertical' || parsed.mode === 'single' || parsed.mode === 'spread' ? parsed.mode : 'single',
      direction: parsed.direction === 'ltr' ? 'ltr' : 'rtl',
      paper:
        parsed.paper === 'midnight' ||
        parsed.paper === 'slate' ||
        parsed.paper === 'sepia' ||
        parsed.paper === 'paper'
          ? parsed.paper
          : 'midnight',
      language: parsed.language === 'HI' ? 'HI' : 'EN',
      zoom: typeof parsed.zoom === 'number' && parsed.zoom >= 60 && parsed.zoom <= 160 ? parsed.zoom : 100,
    };
  } catch {
    return DEFAULT_READER_PREFS;
  }
}

export function saveMangaReaderPrefs(prefs: MangaReaderPrefs): void {
  try {
    localStorage.setItem(READER_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

interface MangaBookmark {
  mediaId: number;
  chapter: number;
  page: number;
  savedAt: number;
}

function loadBookmarks(mediaId: number): MangaBookmark[] {
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return [];
    const all = JSON.parse(raw) as MangaBookmark[];
    return Array.isArray(all) ? all.filter((b) => b.mediaId === mediaId) : [];
  } catch {
    return [];
  }
}

function persistBookmarks(mediaId: number, mediaBookmarks: MangaBookmark[]): void {
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    const existing = raw ? (JSON.parse(raw) as MangaBookmark[]) : [];
    const others = Array.isArray(existing) ? existing.filter((b) => b.mediaId !== mediaId) : [];
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify([...mediaBookmarks, ...others].slice(0, 60)));
  } catch {
    // ignore
  }
}

function buildChapterPages(
  media: AnimeMedia,
  chapter: number,
  lang: MangaLanguage,
): MangaPageData[] {
  const displayTitle = getDisplayTitle(media.title);
  const synopsis = cleanSynopsis(media.description);
  const sentences = synopsis
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 12);
  const primaryGenre = media.genres?.[0] || 'Adventure';
  const secondaryGenre = media.genres?.[1] || 'Drama';
  const leadChar = media.characters?.edges?.[0]?.node?.name?.full || 'Protagonist';
  const allyChar = media.characters?.edges?.[1]?.node?.name?.full || 'Companion';

  const line1 = sentences[0] || `${displayTitle} enters a pivotal chapter of its ${primaryGenre.toLowerCase()} journey.`;
  const line2 = sentences[1] || `Shadows lengthen across the horizon as ${leadChar} weighs every promise made so far.`;

  if (lang === 'HI') {
    return [
      {
        pageNumber: 1,
        title: `अध्याय ${chapter}: नई शुरुआत`,
        sceneLabel: 'कवर स्प्रेड · भाग 01',
        sfx: 'गूँज!!',
        narration: `${displayTitle} — अध्याय ${chapter}। ${primaryGenre} और ${secondaryGenre} से भरी इस कहानी का नया मोड़।`,
        bubbles: [
          {
            speaker: leadChar,
            text: `अगर हम यहाँ रुक गए, तो आगे का रास्ता हमेशा के लिए बंद हो जाएगा।`,
            side: 'right',
          },
          {
            speaker: allyChar,
            text: `तो फिर पीछे मुड़कर मत देखो — मैं तुम्हारे साथ चल रहा हूँ!`,
            side: 'left',
          },
        ],
        layoutVariant: 'splash',
      },
      {
        pageNumber: 2,
        title: `अध्याय ${chapter} · पृष्ठ 2`,
        sceneLabel: 'दृश्य 02 · शहर की खामोशी',
        sfx: 'सरसराहट...',
        narration: `हवा का रुख बदल चुका था। हर कदम के साथ पुराना रहस्य और गहरा होता जा रहा था।`,
        bubbles: [
          {
            speaker: allyChar,
            text: `क्या तुमने देखा? आसमान के उस पार वही निशान फिर उभर आया है।`,
            side: 'right',
          },
          {
            speaker: leadChar,
            text: `हाँ... इसका मतलब है कि समय बहुत कम बचा है।`,
            side: 'left',
          },
        ],
        layoutVariant: 'three-panel',
      },
      {
        pageNumber: 3,
        title: `अध्याय ${chapter} · पृष्ठ 3`,
        sceneLabel: 'दृश्य 03 · टकराव',
        sfx: 'धमाका!!',
        narration: `अचानक सन्नाटा टूट गया। ${primaryGenre} की असली परीक्षा अब शुरू हुई थी।`,
        bubbles: [
          {
            speaker: leadChar,
            text: `संभल जाओ! यह हमला साधारण नहीं है!`,
            side: 'right',
          },
          {
            speaker: allyChar,
            text: `मैंने पूरी तैयारी की है — अपनी पूरी ताकत लगा दो!`,
            side: 'left',
          },
        ],
        layoutVariant: 'action-grid',
      },
      {
        pageNumber: 4,
        title: `अध्याय ${chapter} · पृष्ठ 4`,
        sceneLabel: 'दृश्य 04 · सच का सामना',
        sfx: 'धड़कन...',
        narration: `धुएँ के छँटने के बाद जो सच्चाई सामने आई, उसने दोनों को स्तब्ध कर दिया।`,
        bubbles: [
          {
            speaker: allyChar,
            text: `इतने सालों से हम जिस उत्तर की तलाश में थे, वह यहीं छिपा था।`,
            side: 'left',
          },
          {
            speaker: leadChar,
            text: `चाहे कीमत कुछ भी हो, मैं इसे अधूरा नहीं छोड़ूँगा।`,
            side: 'right',
          },
        ],
        layoutVariant: 'dialogue-focus',
      },
      {
        pageNumber: 5,
        title: `अध्याय ${chapter} · पृष्ठ 5`,
        sceneLabel: 'दृश्य 05 · संकल्प',
        sfx: 'झंकार!!',
        narration: `चुनौती बड़ी थी, पर इरादे उससे भी मज़बूत। अध्याय ${chapter} अपने चरम पर पहुँच चुका था।`,
        bubbles: [
          {
            speaker: leadChar,
            text: `यही वह पल है जिसके लिए हमने हर मुश्किल पार की थी!`,
            side: 'right',
          },
          {
            speaker: allyChar,
            text: `चलो इतिहास बदल देते हैं!`,
            side: 'left',
          },
        ],
        layoutVariant: 'dramatic-split',
      },
      {
        pageNumber: 6,
        title: `अध्याय ${chapter} समाप्त`,
        sceneLabel: 'अंतिम पृष्ठ · आगे जारी...',
        sfx: 'क्रैक...',
        narration: `अध्याय ${chapter} यहीं विराम लेता है। अगले अध्याय में ${displayTitle} का सबसे बड़ा रहस्य खुलेगा।`,
        bubbles: [
          {
            speaker: leadChar,
            text: `यह तो बस शुरुआत है... अगला अध्याय सब कुछ बदल देगा।`,
            side: 'right',
          },
        ],
        layoutVariant: 'cliffhanger',
      },
    ];
  }

  return [
    {
      pageNumber: 1,
      title: `Chapter ${chapter}: Opening Spread`,
      sceneLabel: 'CHAPTER COVER · PAGE 01',
      sfx: 'RUMBLE!!',
      narration: line1,
      bubbles: [
        {
          speaker: leadChar,
          text: `If we hesitate here, everything we fought through will slip away.`,
          side: 'right',
        },
        {
          speaker: allyChar,
          text: `Then don't look back—we finish what started in Chapter ${chapter}!`,
          side: 'left',
        },
      ],
      layoutVariant: 'splash',
    },
    {
      pageNumber: 2,
      title: `Chapter ${chapter} · Page 2`,
      sceneLabel: 'PANEL SEQUENCE · SILENCE BEFORE THE STORM',
      sfx: 'WHOOSH...',
      narration: line2,
      bubbles: [
        {
          speaker: allyChar,
          text: `Did you feel that shift in the air? Something is watching from above.`,
          side: 'right',
        },
        {
          speaker: leadChar,
          text: `Stay sharp. The boundary ahead has already been broken.`,
          side: 'left',
        },
      ],
      layoutVariant: 'three-panel',
    },
    {
      pageNumber: 3,
      title: `Chapter ${chapter} · Page 3`,
      sceneLabel: `CONFRONTATION · ${primaryGenre.toUpperCase()}`,
      sfx: 'CLANG!!',
      narration: `Steel meets resolve across jagged panel lines as the true test of ${displayTitle} erupts.`,
      bubbles: [
        {
          speaker: leadChar,
          text: `Move now! That strike wasn't aimed at me—it was aimed at the seal!`,
          side: 'right',
        },
        {
          speaker: allyChar,
          text: `I've got your flank—don't hold back a single ounce of strength!`,
          side: 'left',
        },
      ],
      layoutVariant: 'action-grid',
    },
    {
      pageNumber: 4,
      title: `Chapter ${chapter} · Page 4`,
      sceneLabel: `REVELATION · ${secondaryGenre.toUpperCase()}`,
      sfx: 'THUMP...',
      narration: `When the dust settles, an unspoken truth surfaces between old rivals and allies alike.`,
      bubbles: [
        {
          speaker: allyChar,
          text: `All this time, the answer wasn't buried in legends—it was right in front of us.`,
          side: 'left',
        },
        {
          speaker: leadChar,
          text: `No matter what it costs, I will see this promise through to the end.`,
          side: 'right',
        },
      ],
      layoutVariant: 'dialogue-focus',
    },
    {
      pageNumber: 5,
      title: `Chapter ${chapter} · Page 5`,
      sceneLabel: 'CLIMAX · UNBROKEN RESOLVE',
      sfx: 'FLASH!!',
      narration: `Light slices through the monochrome ink as Chapter ${chapter} reaches its turning point.`,
      bubbles: [
        {
          speaker: leadChar,
          text: `This is the moment every scar and detour was leading toward!`,
          side: 'right',
        },
        {
          speaker: allyChar,
          text: `Let's carve our own ending into the next page!`,
          side: 'left',
        },
      ],
      layoutVariant: 'dramatic-split',
    },
    {
      pageNumber: 6,
      title: `End of Chapter ${chapter}`,
      sceneLabel: 'FINAL PANEL · TO BE CONTINUED',
      sfx: 'CRACK...',
      narration: `End of Chapter ${chapter}. Mark your reading progress or advance to Chapter ${chapter + 1} to continue ${displayTitle}.`,
      bubbles: [
        {
          speaker: leadChar,
          text: `That was only the prologue... the real battle begins next chapter.`,
          side: 'right',
        },
      ],
      layoutVariant: 'cliffhanger',
    },
  ];
}

const PAPER_STYLES: Record<MangaPaperTheme, { label: string; shell: string; frame: string }> = {
  midnight: {
    label: 'Midnight',
    shell: 'bg-[#090D16] text-slate-100',
    frame: 'bg-white text-slate-950 border-slate-800',
  },
  slate: {
    label: 'Slate',
    shell: 'bg-slate-900 text-slate-100',
    frame: 'bg-slate-50 text-slate-950 border-slate-700',
  },
  sepia: {
    label: 'Sepia',
    shell: 'bg-[#EFE6D5] text-stone-900',
    frame: 'bg-[#FBF6EC] text-stone-900 border-stone-300',
  },
  paper: {
    label: 'Paper',
    shell: 'bg-slate-100 text-slate-900',
    frame: 'bg-white text-slate-950 border-slate-300',
  },
};

const MangaPageSheet: React.FC<{
  page: MangaPageData;
  media: AnimeMedia;
  chapter: number;
  paper: MangaPaperTheme;
  totalPages: number;
}> = ({ page, media, chapter, paper, totalPages }) => {
  const [imgSrc, setImgSrc] = useState(
    page.customImageUrl || media.coverImage.extraLarge || media.coverImage.large || ASSETS.mangaBanner,
  );
  const displayTitle = getDisplayTitle(media.title);

  useEffect(() => {
    setImgSrc(
      page.customImageUrl || media.coverImage.extraLarge || media.coverImage.large || ASSETS.mangaBanner,
    );
  }, [page.customImageUrl, media.coverImage.extraLarge, media.coverImage.large]);

  if (page.customImageUrl) {
    return (
      <figure className={`relative w-full rounded-lg overflow-hidden border shadow-2xl ${PAPER_STYLES[paper].frame}`}>
        <img
          src={imgSrc}
          alt={`${displayTitle} Chapter ${chapter} Page ${page.pageNumber}`}
          referrerPolicy="no-referrer"
          onError={() => setImgSrc(ASSETS.mangaBanner)}
          className="w-full h-auto block select-none"
        />
        <figcaption className="px-3 py-1.5 text-[11px] font-mono-nums flex items-center justify-between bg-black/85 text-slate-200">
          <span>
            {displayTitle} · Ch. {chapter}
          </span>
          <span>
            Page {page.pageNumber} / {totalPages}
          </span>
        </figcaption>
      </figure>
    );
  }

  const halftoneStyle = {
    backgroundImage: 'radial-gradient(rgba(15, 23, 42, 0.16) 1px, transparent 1px)',
    backgroundSize: '6px 6px',
  };

  return (
    <article
      className={`relative w-full aspect-[2/3] rounded-md overflow-hidden border-2 shadow-2xl flex flex-col p-3 sm:p-4 select-none ${PAPER_STYLES[paper].frame}`}
    >
      {/* Manga Page Header Margin */}
      <div className="flex items-center justify-between text-[10px] font-mono-nums uppercase tracking-wider text-slate-500 pb-2 border-b border-slate-300/80">
        <span className="truncate max-w-[65%] font-semibold">
          {displayTitle} · CH.{chapter}
        </span>
        <span>
          P.{String(page.pageNumber).padStart(2, '0')} / {String(totalPages).padStart(2, '0')}
        </span>
      </div>

      {/* Comic Panel Grid */}
      <div className="flex-1 grid grid-rows-12 gap-2.5 pt-2.5 min-h-0">
        {/* Top Establishing Panel */}
        <div
          className={`relative overflow-hidden border-2 border-slate-900 bg-slate-950 ${
            page.layoutVariant === 'splash' || page.layoutVariant === 'cliffhanger'
              ? 'row-span-7'
              : 'row-span-5'
          }`}
        >
          <img
            src={imgSrc}
            alt={page.title}
            referrerPolicy="no-referrer"
            onError={() => setImgSrc(ASSETS.mangaBanner)}
            className="w-full h-full object-cover grayscale contrast-125 brightness-95"
            style={{
              objectPosition:
                page.pageNumber % 3 === 0
                  ? '50% 25%'
                  : page.pageNumber % 3 === 1
                    ? '50% 50%'
                    : '50% 75%',
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25" />

          {/* Dynamic Speed Lines SVG Accent */}
          <svg
            aria-hidden="true"
            viewBox="0 0 400 260"
            className="absolute inset-0 w-full h-full opacity-25 pointer-events-none"
            preserveAspectRatio="none"
          >
            <g stroke="#ffffff" strokeWidth="1.2">
              <line x1="0" y1="0" x2="170" y2="115" />
              <line x1="80" y1="0" x2="185" y2="110" />
              <line x1="400" y1="0" x2="230" y2="115" />
              <line x1="400" y1="90" x2="245" y2="130" />
              <line x1="0" y1="260" x2="165" y2="145" />
              <line x1="400" y1="260" x2="235" y2="145" />
            </g>
          </svg>

          {/* Top Narration Box */}
          <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-2">
            <span className="px-2 py-0.5 bg-white text-slate-950 border border-slate-900 text-[10px] font-bold tracking-wider uppercase">
              {page.sceneLabel}
            </span>
            <span className="px-2 py-0.5 bg-slate-950 text-white border border-white/60 text-xs font-black italic tracking-tight">
              {page.sfx}
            </span>
          </div>

          {page.layoutVariant === 'splash' && (
            <div className="absolute bottom-3 left-3 right-3 bg-white/95 text-slate-950 border-2 border-slate-900 p-2.5 shadow">
              <p className="text-xs sm:text-sm font-extrabold font-display tracking-tight">
                {page.title}
              </p>
            </div>
          )}
        </div>

        {/* Middle / Bottom Split Panels with Speech Bubbles */}
        <div
          className={`grid gap-2.5 min-h-0 ${
            page.layoutVariant === 'splash' || page.layoutVariant === 'cliffhanger'
              ? 'row-span-5 grid-cols-1'
              : 'row-span-7 grid-cols-12'
          }`}
        >
          {page.layoutVariant !== 'splash' && page.layoutVariant !== 'cliffhanger' ? (
            <>
              <div
                className="col-span-5 relative border-2 border-slate-900 p-2.5 flex flex-col justify-between overflow-hidden bg-slate-100"
                style={halftoneStyle}
              >
                <div className="bg-white border border-slate-900 p-2 text-[11px] sm:text-xs leading-snug text-slate-900 shadow-xs">
                  {page.narration}
                </div>
                <div className="mt-2 pt-2 border-t border-dashed border-slate-400 flex items-center justify-between text-[10px] font-mono-nums text-slate-600">
                  <span>{media.format}</span>
                  <span>{media.seasonYear || 'SERIES'}</span>
                </div>
              </div>

              <div className="col-span-7 relative border-2 border-slate-900 p-2.5 sm:p-3 flex flex-col justify-center gap-2.5 bg-white overflow-hidden">
                {page.bubbles.map((bubble, idx) => (
                  <div
                    key={idx}
                    className={`max-w-[92%] rounded-2xl border-2 border-slate-900 px-3 py-2 bg-white shadow-xs ${
                      bubble.side === 'right' ? 'self-end rounded-br-xs' : 'self-start rounded-bl-xs'
                    }`}
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">
                      {bubble.speaker}
                    </p>
                    <p className="text-xs sm:text-sm font-medium leading-snug text-slate-950">
                      {bubble.text}
                    </p>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div
              className="relative border-2 border-slate-900 p-3 flex flex-col justify-between gap-2 bg-white overflow-hidden"
              style={halftoneStyle}
            >
              <div className="bg-white border border-slate-900 px-2.5 py-2 text-xs leading-snug text-slate-900">
                {page.narration}
              </div>
              <div className="flex flex-col gap-2">
                {page.bubbles.map((bubble, idx) => (
                  <div
                    key={idx}
                    className={`max-w-[88%] rounded-2xl border-2 border-slate-900 px-3 py-2 bg-white ${
                      bubble.side === 'right' ? 'self-end rounded-br-xs' : 'self-start rounded-bl-xs'
                    }`}
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {bubble.speaker}
                    </p>
                    <p className="text-xs sm:text-sm font-semibold leading-snug text-slate-950">
                      {bubble.text}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer Page Stamp */}
      <div className="pt-2 flex items-center justify-between text-[10px] font-mono-nums text-slate-500">
        <span>ANIMEVERSE MANGA READER</span>
        <span>
          {page.pageNumber} / {totalPages}
        </span>
      </div>
    </article>
  );
};

export const MangaReaderView: React.FC<MangaReaderViewProps> = ({
  media,
  trackedEntry,
  privateMediaBaseUrl = '',
  onMarkChapterRead,
  onBack,
  onOpenDetail,
}) => {
  const totalChapters = Math.max(1, Math.min(media.chapters || 24, 500));
  const initialChapter = Math.min(totalChapters, Math.max(1, (trackedEntry?.progress || 0) + 1));

  const [chapter, setChapter] = useState(initialChapter);
  const [currentPage, setCurrentPage] = useState(() => loadSavedPage(media.id, initialChapter));
  const [prefs, setPrefs] = useState<MangaReaderPrefs>(loadMangaReaderPrefs);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [customPageUrls, setCustomPageUrls] = useState<string[]>([]);
  const [remoteDirUrl, setRemoteDirUrl] = useState(
    privateMediaBaseUrl ? `${privateMediaBaseUrl}/${media.id}/ch-${initialChapter}` : '',
  );
  const [remotePageCount, setRemotePageCount] = useState(6);
  const [bookmarks, setBookmarks] = useState<MangaBookmark[]>(() => loadBookmarks(media.id));
  const [markingRead, setMarkingRead] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

  const readerContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const displayTitle = getDisplayTitle(media.title);

  useEffect(() => {
    saveMangaReaderPrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    savePageProgress(media.id, chapter, currentPage);
  }, [media.id, chapter, currentPage]);

  useEffect(() => {
    setBookmarks(loadBookmarks(media.id));
  }, [media.id]);

  // Cleanup local blob object URLs on unmount or replacement
  useEffect(() => {
    return () => {
      customPageUrls.forEach((u) => {
        if (u.startsWith('blob:')) URL.revokeObjectURL(u);
      });
    };
  }, [customPageUrls]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const pages: MangaPageData[] = useMemo(() => {
    if (customPageUrls.length > 0) {
      return customPageUrls.map((url, idx) => ({
        pageNumber: idx + 1,
        title: `Chapter ${chapter} · Page ${idx + 1}`,
        sceneLabel: 'CUSTOM CHAPTER PAGE',
        sfx: '',
        narration: '',
        bubbles: [],
        customImageUrl: url,
        layoutVariant: 'splash',
      }));
    }
    return buildChapterPages(media, chapter, prefs.language);
  }, [customPageUrls, media, chapter, prefs.language]);

  const totalPages = pages.length;
  const pageStep = prefs.mode === 'spread' ? 2 : 1;

  const goToNextPage = useCallback(() => {
    setCurrentPage((prev) => {
      if (prev + pageStep <= totalPages) {
        return prev + pageStep;
      }
      if (chapter < totalChapters) {
        setChapter((c) => Math.min(totalChapters, c + 1));
        setCustomPageUrls([]);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return 1;
      }
      return totalPages;
    });
  }, [pageStep, totalPages, chapter, totalChapters]);

  const goToPrevPage = useCallback(() => {
    setCurrentPage((prev) => {
      if (prev - pageStep >= 1) {
        return prev - pageStep;
      }
      if (chapter > 1) {
        setChapter((c) => Math.max(1, c - 1));
        setCustomPageUrls([]);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return 1;
      }
      return 1;
    });
  }, [pageStep, chapter]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && readerContainerRef.current) {
        await readerContainerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be restricted inside sandboxed iframes
    }
  }, []);

  const handleSelectChapter = useCallback(
    (nextChapter: number) => {
      const clamped = Math.max(1, Math.min(totalChapters, nextChapter));
      setChapter(clamped);
      setCurrentPage(loadSavedPage(media.id, clamped));
      setCustomPageUrls([]);
      if (privateMediaBaseUrl) {
        setRemoteDirUrl(`${privateMediaBaseUrl}/${media.id}/ch-${clamped}`);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [totalChapters, media.id, privateMediaBaseUrl],
  );

  // Power-user keyboard navigation respecting RTL / LTR direction
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (e.key === 'ArrowRight' || key === 'd') {
        e.preventDefault();
        if (prefs.direction === 'rtl') goToPrevPage();
        else goToNextPage();
      } else if (e.key === 'ArrowLeft' || key === 'a') {
        e.preventDefault();
        if (prefs.direction === 'rtl') goToNextPage();
        else goToPrevPage();
      } else if (key === 'j' || (e.key === ' ' && !e.shiftKey && prefs.mode !== 'vertical')) {
        e.preventDefault();
        goToNextPage();
      } else if (key === 'k' || (e.key === ' ' && e.shiftKey && prefs.mode !== 'vertical')) {
        e.preventDefault();
        goToPrevPage();
      } else if (e.key === ']' && chapter < totalChapters) {
        e.preventDefault();
        handleSelectChapter(chapter + 1);
      } else if (e.key === '[' && chapter > 1) {
        e.preventDefault();
        handleSelectChapter(chapter - 1);
      } else if (key === 'r') {
        e.preventDefault();
        setPrefs((p) => ({ ...p, direction: p.direction === 'rtl' ? 'ltr' : 'rtl' }));
      } else if (key === 'z') {
        e.preventDefault();
        setZenMode((prev) => !prev);
        setSettingsOpen(false);
      } else if (key === 'f') {
        e.preventDefault();
        void toggleFullscreen();
      } else if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (shortcutsOpen) setShortcutsOpen(false);
        else if (zenMode) setZenMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    prefs.direction,
    prefs.mode,
    chapter,
    totalChapters,
    zenMode,
    shortcutsOpen,
    goToNextPage,
    goToPrevPage,
    handleSelectChapter,
    toggleFullscreen,
  ]);

  const handleUploadLocalPages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true }),
    );
    if (!files.length) return;
    customPageUrls.forEach((u) => {
      if (u.startsWith('blob:')) URL.revokeObjectURL(u);
    });
    const urls = files.map((file) => URL.createObjectURL(file));
    setCustomPageUrls(urls);
    setCurrentPage(1);
    setStatusNotice(`Loaded ${files.length} local manga page${files.length === 1 ? '' : 's'}.`);
    setTimeout(() => setStatusNotice(''), 3000);
    e.target.value = '';
  };

  const handleLoadRemoteDirectory = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = remoteDirUrl.trim().replace(/\/+$/, '');
    if (!cleaned || (!cleaned.startsWith('https://') && !cleaned.startsWith('http://'))) {
      setStatusNotice('Enter a valid http:// or https:// chapter folder URL.');
      return;
    }
    const count = Math.max(1, Math.min(60, remotePageCount));
    const urls = Array.from({ length: count }, (_, idx) => `${cleaned}/${String(idx + 1).padStart(2, '0')}.jpg`);
    setCustomPageUrls(urls);
    setCurrentPage(1);
    setStatusNotice(`Loaded ${count} pages from private server folder.`);
    setTimeout(() => setStatusNotice(''), 3000);
  };

  const isCurrentBookmarked = bookmarks.some(
    (b) => b.chapter === chapter && b.page === currentPage,
  );

  const handleToggleBookmark = () => {
    const next = isCurrentBookmarked
      ? bookmarks.filter((b) => !(b.chapter === chapter && b.page === currentPage))
      : [{ mediaId: media.id, chapter, page: currentPage, savedAt: Date.now() }, ...bookmarks];
    setBookmarks(next);
    persistBookmarks(media.id, next);
    setStatusNotice(
      isCurrentBookmarked
        ? `Removed bookmark for Ch.${chapter} P.${currentPage}.`
        : `Bookmarked Ch.${chapter} Page ${currentPage}.`,
    );
    setTimeout(() => setStatusNotice(''), 2500);
  };

  const handleMarkRead = async () => {
    setMarkingRead(true);
    try {
      await onMarkChapterRead(media, chapter);
      setStatusNotice(`Chapter ${chapter} saved to your reading progress!`);
      setTimeout(() => setStatusNotice(''), 3000);
    } finally {
      setMarkingRead(false);
    }
  };

  const handleDownloadOfflineChapter = () => {
    const safeTitle = displayTitle.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
    const pagesHtml = pages
      .map(
        (p) => `
      <section class="page">
        <header><span>${displayTitle} — Ch. ${chapter}</span><span>Page ${p.pageNumber}/${totalPages}</span></header>
        <h2>${p.title}</h2>
        <p class="narration">${p.narration}</p>
        ${p.bubbles
          .map(
            (b) =>
              `<div class="bubble ${b.side}"><strong>${b.speaker}</strong><p>${b.text}</p></div>`,
          )
          .join('')}
      </section>`,
      )
      .join('\n');

    const html = `<!doctype html>
<html lang="${prefs.language === 'HI' ? 'hi' : 'en'}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${displayTitle} — Chapter ${chapter} (Offline Manga Reader)</title>
<style>
  body { margin:0; padding:24px; background:#090D16; color:#f8fafc; font-family:system-ui,sans-serif; }
  .wrap { max-width:760px; margin:0 auto; display:flex; flex-direction:column; gap:24px; }
  .page { background:#fff; color:#0f172a; border:2px solid #0f172a; border-radius:8px; padding:20px; }
  header { display:flex; justify-content:space-between; font-size:12px; color:#475569; border-bottom:1px solid #cbd5e1; padding-bottom:8px; margin-bottom:14px; }
  h2 { margin:0 0 12px; font-size:18px; }
  .narration { background:#f1f5f9; border:1px solid #0f172a; padding:12px; font-size:14px; line-height:1.5; }
  .bubble { border:2px solid #0f172a; border-radius:16px; padding:10px 14px; margin-top:10px; max-width:85%; }
  .bubble.right { margin-left:auto; }
  .bubble strong { font-size:11px; text-transform:uppercase; color:#475569; }
  .bubble p { margin:4px 0 0; font-size:14px; }
</style>
</head>
<body><div class="wrap">${pagesHtml}</div></body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeTitle}_ch${chapter}_${prefs.language.toLowerCase()}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatusNotice(`Downloaded Chapter ${chapter} offline reader file.`);
    setTimeout(() => setStatusNotice(''), 3000);
  };

  // Compute displayed pages for single or double-page spread
  const visibleSpreadPages = useMemo(() => {
    if (prefs.mode === 'vertical') return pages;
    if (prefs.mode === 'single') {
      const target = pages[Math.min(currentPage - 1, totalPages - 1)];
      return target ? [target] : [];
    }
    const first = pages[Math.min(currentPage - 1, totalPages - 1)];
    const second = pages[currentPage] || null;
    const pair = second ? [first, second] : first ? [first] : [];
    return prefs.direction === 'rtl' && pair.length === 2 ? [pair[1], pair[0]] : pair;
  }, [prefs.mode, prefs.direction, pages, currentPage, totalPages]);

  const maxWidthPx = Math.round((prefs.mode === 'spread' ? 1120 : 680) * (prefs.zoom / 100));
  const chapterProgressPct = Math.round((currentPage / totalPages) * 100);
  const alreadyMarked = (trackedEntry?.progress || 0) >= chapter;

  return (
    <div
      ref={readerContainerRef}
      className={`min-h-[calc(100vh-4rem)] flex flex-col transition-colors duration-150 ${PAPER_STYLES[prefs.paper].shell}`}
    >
      {/* Zen Mode Floating Exit Control */}
      {zenMode && (
        <div className="fixed top-20 right-4 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZenMode(false)}
            className="px-3 py-1.5 rounded-lg bg-slate-950/90 hover:bg-slate-900 text-slate-100 border border-slate-700 text-xs font-medium shadow-lg backdrop-blur-md inline-flex items-center gap-1.5"
            title="Exit Zen Mode (Z or Esc)"
          >
            <Eye className="w-3.5 h-3.5 text-blue-400" />
            <span>Exit Zen (Z)</span>
          </button>
        </div>
      )}

      {/* Top Reader Control Bar */}
      {!zenMode && (
        <div className="sticky top-16 z-30 border-b border-slate-200/20 bg-slate-950/90 text-slate-100 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            {/* Left: Back + Title + Chapter Picker */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onBack}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors shrink-0"
                aria-label="Exit Manga Reader"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenDetail(media)}
                  className="text-sm sm:text-base font-bold font-display text-white hover:text-blue-400 truncate block max-w-[200px] sm:max-w-xs text-left"
                >
                  {displayTitle}
                </button>
                <p className="text-xs text-slate-400 font-mono-nums">
                  Chapter {chapter} of {totalChapters} · Page {currentPage}/{totalPages}
                </p>
              </div>
            </div>

            {/* Center: Chapter Switcher */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={chapter <= 1}
                onClick={() => handleSelectChapter(chapter - 1)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Prev Ch</span>
              </button>

              <select
                aria-label="Select chapter"
                value={chapter}
                onChange={(e) => handleSelectChapter(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono-nums text-white focus:outline-none focus:border-blue-500"
              >
                {Array.from({ length: Math.min(totalChapters, 200) }, (_, i) => i + 1).map((ch) => (
                  <option key={ch} value={ch}>
                    Ch. {ch}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={chapter >= totalChapters}
                onClick={() => handleSelectChapter(chapter + 1)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium inline-flex items-center gap-1"
              >
                <span className="hidden sm:inline">Next Ch</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Right: Reader Actions */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setPrefs((p) => ({ ...p, language: p.language === 'EN' ? 'HI' : 'EN' }))
                }
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium inline-flex items-center gap-1.5"
                title="Switch chapter translation language"
              >
                <Globe className="w-3.5 h-3.5 text-blue-400" />
                <span>{prefs.language === 'HI' ? 'हिन्दी' : 'English'}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleBookmark}
                aria-label="Bookmark current page"
                className={`p-2 rounded-lg transition-colors ${
                  isCurrentBookmarked
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
                title={isCurrentBookmarked ? 'Remove bookmark' : 'Bookmark page'}
              >
                <Bookmark className={`w-4 h-4 ${isCurrentBookmarked ? 'fill-current' : ''}`} />
              </button>

              <button
                type="button"
                onClick={handleDownloadOfflineChapter}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                title="Download chapter for offline reading"
                aria-label="Download chapter for offline reading"
              >
                <Download className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleMarkRead}
                disabled={markingRead}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  alreadyMarked
                    ? 'bg-emerald-600 text-white'
                    : 'bg-blue-600 hover:bg-blue-500 text-white'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{alreadyMarked ? `Ch.${chapter} Read` : `Mark Ch.${chapter} Read`}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setZenMode(true);
                  setSettingsOpen(false);
                }}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                aria-label="Enter Zen reading mode"
                title="Zen Mode (Z)"
              >
                <EyeOff className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setShortcutsOpen((prev) => !prev)}
                className={`hidden sm:inline-flex p-2 rounded-lg transition-colors ${
                  shortcutsOpen
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
                aria-label="Keyboard shortcuts"
                title="Keyboard Shortcuts (?)"
              >
                <Keyboard className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen((prev) => !prev)}
                className={`p-2 rounded-lg transition-colors ${
                  settingsOpen
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
                aria-label="Reader settings"
                title="Reader display & source settings"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                className="hidden sm:inline-flex p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                title="Fullscreen (F)"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Thin reading progress bar */}
          <div className="h-1 w-full bg-slate-800">
            <div
              className="h-full bg-blue-500 transition-all duration-150"
              style={{ width: `${chapterProgressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Status Notice Toast */}
      {statusNotice && (
        <div className="max-w-3xl mx-auto w-full px-4 pt-3">
          <div className="px-3.5 py-2 rounded-lg bg-blue-600/15 border border-blue-500/30 text-blue-400 text-xs font-medium text-center">
            {statusNotice}
          </div>
        </div>
      )}

      {/* Collapsible Reader Settings Drawer */}
      {settingsOpen && (
        <div className="border-b border-slate-700/60 bg-slate-900/95 text-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold font-display flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-blue-400" />
                <span>Reader Layout, Theme &amp; Chapter Source</span>
              </h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              {/* Reading Mode */}
              <div className="space-y-2">
                <p className="text-slate-400 font-medium">Page Layout</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['single', 'Single', FileText],
                      ['spread', 'Spread', Columns2],
                      ['vertical', 'Webtoon', AlignVerticalJustifyStart],
                    ] as [MangaReadingMode, string, React.FC<{ className?: string }>][]
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, mode: id }))}
                      className={`px-2 py-2 rounded-lg border flex flex-col items-center gap-1 transition-colors ${
                        prefs.mode === id
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Reading Direction */}
              <div className="space-y-2">
                <p className="text-slate-400 font-medium">Reading Direction</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['rtl', 'Right → Left (Manga)'],
                      ['ltr', 'Left → Right'],
                    ] as [MangaDirection, string][]
                  ).map(([dir, label]) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, direction: dir }))}
                      className={`px-2.5 py-2 rounded-lg border font-medium transition-colors ${
                        prefs.direction === dir
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Background Theme */}
              <div className="space-y-2">
                <p className="text-slate-400 font-medium">Reading Surface</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {(Object.keys(PAPER_STYLES) as MangaPaperTheme[]).map((themeKey) => (
                    <button
                      key={themeKey}
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, paper: themeKey }))}
                      className={`px-2 py-2 rounded-lg border font-medium transition-colors ${
                        prefs.paper === themeKey
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {PAPER_STYLES[themeKey].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Zoom Controls */}
              <div className="space-y-2">
                <p className="text-slate-400 font-medium">Page Zoom ({prefs.zoom}%)</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPrefs((p) => ({ ...p, zoom: Math.max(60, p.zoom - 10) }))}
                    className="p-2 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-600"
                    aria-label="Zoom out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="range"
                    min={60}
                    max={160}
                    step={10}
                    value={prefs.zoom}
                    onChange={(e) => setPrefs((p) => ({ ...p, zoom: Number(e.target.value) }))}
                    className="flex-1 accent-blue-500"
                    aria-label="Zoom percentage"
                  />
                  <button
                    type="button"
                    onClick={() => setPrefs((p) => ({ ...p, zoom: Math.min(160, p.zoom + 10) }))}
                    className="p-2 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-600"
                    aria-label="Zoom in"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrefs(DEFAULT_READER_PREFS)}
                    className="p-2 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-600"
                    title="Reset reader defaults"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Local Image Upload + Private DNS Manga Server Loader */}
            <div className="pt-4 border-t border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleUploadLocalPages}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5 text-blue-400" />
                  <span>Load Local Manga Pages (.jpg / .png / .webp)</span>
                </button>
                {customPageUrls.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomPageUrls([]);
                      setCurrentPage(1);
                    }}
                    className="px-3 py-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white"
                  >
                    Restore Built-in Chapter
                  </button>
                )}
              </div>

              <form onSubmit={handleLoadRemoteDirectory} className="flex flex-wrap items-center gap-2">
                <input
                  type="url"
                  value={remoteDirUrl}
                  onChange={(e) => setRemoteDirUrl(e.target.value)}
                  placeholder="Private DNS chapter folder URL (e.g. https://manga.home.arpa/ch-1)"
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
                />
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={remotePageCount}
                  onChange={(e) => setRemotePageCount(Number(e.target.value))}
                  aria-label="Number of pages"
                  className="w-16 px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 font-mono-nums"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
                >
                  Load URL
                </button>
              </form>
            </div>

            {/* Bookmarks List */}
            {bookmarks.length > 0 && (
              <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-400 font-medium">Saved Bookmarks:</span>
                {bookmarks.map((bm) => (
                  <button
                    key={`${bm.chapter}-${bm.page}`}
                    type="button"
                    onClick={() => {
                      setChapter(bm.chapter);
                      setCurrentPage(bm.page);
                      setSettingsOpen(false);
                    }}
                    className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-blue-600 text-slate-200 font-mono-nums transition-colors"
                  >
                    Ch.{bm.chapter} · P.{bm.page}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Reading Stage */}
      <div className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-6 sm:py-8 flex flex-col items-center">
        {prefs.mode === 'vertical' ? (
          <div className="w-full space-y-5" style={{ maxWidth: `${maxWidthPx}px` }}>
            {pages.map((p) => (
              <div
                key={p.pageNumber}
                onMouseEnter={() => setCurrentPage(p.pageNumber)}
              >
                <MangaPageSheet
                  page={p}
                  media={media}
                  chapter={chapter}
                  paper={prefs.paper}
                  totalPages={totalPages}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="relative w-full flex flex-col items-center" style={{ maxWidth: `${maxWidthPx}px` }}>
            <div
              className={`w-full grid gap-4 ${
                prefs.mode === 'spread' && visibleSpreadPages.length === 2
                  ? 'grid-cols-1 md:grid-cols-2'
                  : 'grid-cols-1'
              }`}
            >
              {visibleSpreadPages.map((p) => (
                <MangaPageSheet
                  key={p.pageNumber}
                  page={p}
                  media={media}
                  chapter={chapter}
                  paper={prefs.paper}
                  totalPages={totalPages}
                />
              ))}
            </div>

            {/* Tap / Click Left & Right Navigation Overlays */}
            <button
              type="button"
              onClick={() => (prefs.direction === 'rtl' ? goToNextPage() : goToPrevPage())}
              aria-label={prefs.direction === 'rtl' ? 'Next page' : 'Previous page'}
              className="hidden sm:flex items-center justify-start pl-2 absolute inset-y-0 left-0 w-1/4 opacity-0 hover:opacity-100 transition-opacity cursor-pointer group"
            >
              <span className="p-2.5 rounded-full bg-black/65 text-white backdrop-blur-sm">
                <ChevronLeft className="w-5 h-5" />
              </span>
            </button>
            <button
              type="button"
              onClick={() => (prefs.direction === 'rtl' ? goToPrevPage() : goToNextPage())}
              aria-label={prefs.direction === 'rtl' ? 'Previous page' : 'Next page'}
              className="hidden sm:flex items-center justify-end pr-2 absolute inset-y-0 right-0 w-1/4 opacity-0 hover:opacity-100 transition-opacity cursor-pointer group"
            >
              <span className="p-2.5 rounded-full bg-black/65 text-white backdrop-blur-sm">
                <ChevronRight className="w-5 h-5" />
              </span>
            </button>
          </div>
        )}

        {/* Bottom Page Scrubber & Chapter Navigation */}
        <div className="w-full max-w-2xl mt-8 p-4 rounded-2xl bg-slate-900/90 text-slate-100 border border-slate-800 space-y-4">
          {prefs.mode !== 'vertical' && (
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={goToPrevPage}
                disabled={currentPage <= 1 && chapter <= 1}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              <div className="flex-1 flex items-center gap-3">
                <input
                  type="range"
                  min={1}
                  max={totalPages}
                  value={currentPage}
                  onChange={(e) => setCurrentPage(Number(e.target.value))}
                  aria-label="Jump to page"
                  className="w-full accent-blue-500"
                />
                <span className="text-xs font-mono-nums text-slate-300 whitespace-nowrap">
                  {currentPage} / {totalPages}
                </span>
              </div>

              <button
                type="button"
                onClick={goToNextPage}
                disabled={currentPage >= totalPages && chapter >= totalChapters}
                className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <span>{currentPage >= totalPages && chapter < totalChapters ? 'Next Ch' : 'Next'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800 text-xs text-slate-400">
            <span className="font-mono-nums">
              {prefs.direction === 'rtl' ? 'RTL (Manga)' : 'LTR'} · Keys: Arrows/A/D, [/] Chapters, Z Zen, R Flip, ? Help
            </span>
            <div className="flex items-center gap-2">
              {chapter < totalChapters && (
                <button
                  type="button"
                  onClick={() => handleSelectChapter(chapter + 1)}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold"
                >
                  Continue to Chapter {chapter + 1}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Keyboard Shortcuts Reference Overlay */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShortcutsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Manga Reader Keyboard Shortcuts"
        >
          <div
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 text-slate-100 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-blue-400" />
                <h3 className="text-sm font-bold font-display">Reader Keyboard Shortcuts</h3>
              </div>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400"
                aria-label="Close shortcuts"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 gap-2.5 text-xs">
              {[
                ['← / → or A / D', 'Turn page (respects RTL/LTR direction)'],
                ['Space / J / K', 'Next / Previous page'],
                ['[ / ]', 'Previous / Next chapter'],
                ['R', 'Toggle Right-to-Left / Left-to-Right'],
                ['Z', 'Toggle Zen (distraction-free) mode'],
                ['F', 'Toggle Fullscreen'],
                ['?', 'Show or hide this shortcuts guide'],
              ].map(([keys, desc]) => (
                <div key={keys} className="flex items-center justify-between gap-4">
                  <span className="text-slate-300">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 font-mono-nums text-blue-300 shrink-0">
                    {keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
