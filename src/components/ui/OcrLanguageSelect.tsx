import { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';
import { OCR_LANGUAGES, getOcrLanguage, setOcrLanguage } from '../../lib/ocr-engine';

interface OcrLanguageSelectProps {
  className?: string;
  compact?: boolean;
}

export default function OcrLanguageSelect({
  className = '',
  compact = false,
}: OcrLanguageSelectProps) {
  const [lang, setLang] = useState('eng+deu+fra+spa');

  useEffect(() => {
    setLang(getOcrLanguage());
    const onChange = (event: Event) => {
      const custom = event as CustomEvent<string>;
      setLang(typeof custom.detail === 'string' ? custom.detail : getOcrLanguage());
    };
    window.addEventListener('ocr-language-changed', onChange);
    return () => window.removeEventListener('ocr-language-changed', onChange);
  }, []);

  return (
    <label
      title="PaddleOCR language pack (downloads locally once & caches offline)"
      className={`inline-flex items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-zinc-700 dark:text-zinc-300 ${
        compact ? 'h-7 px-1.5 text-[11px]' : 'h-8 px-2 text-xs'
      } ${className}`}
    >
      <Globe className="h-3 w-3 shrink-0 text-zinc-400" />
      <select
        aria-label="OCR language"
        value={lang}
        onChange={(e) => {
          const next = e.target.value;
          setLang(next);
          setOcrLanguage(next);
        }}
        className="max-w-[140px] bg-transparent text-inherit outline-none"
      >
        {OCR_LANGUAGES.map((item) => (
          <option key={item.code} value={item.code} className="bg-white text-zinc-950 dark:bg-zinc-950 dark:text-zinc-100">
            {item.label}
          </option>
        ))}
      </select>
    </label>
  );
}
