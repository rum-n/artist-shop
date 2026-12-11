'use client';

import Image from 'next/image';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import { useState, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { useLocale, useTranslations } from 'next-intl';
import { SITE } from '@/lib/site';

type AboutContent = { en: string; bg: string };

export default function About() {
  const [aboutContent, setAboutContent] = useState<AboutContent>({ en: '', bg: '' });
  const [portrait, setPortrait] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const locale = useLocale();
  const t = useTranslations('AboutPage');

  useEffect(() => {
    const load = async () => {
      const [contentResult, portraitResult] = await Promise.allSettled([
        fetch('/api/settings/about-me').then((r) => r.json()),
        fetch('/api/settings/portrait').then((r) => r.json()),
      ]);

      if (contentResult.status === 'fulfilled') {
        setAboutContent({
          en: contentResult.value.content?.en || '',
          bg: contentResult.value.content?.bg || '',
        });
      } else {
        console.error('Error fetching about content:', contentResult.reason);
      }

      setPortrait(
        portraitResult.status === 'fulfilled'
          ? portraitResult.value.imageUrl || SITE.portrait
          : SITE.portrait
      );

      setIsLoading(false);
    };

    load();
  }, []);

  // Fall back to the other language rather than show an empty page while
  // only one version has been written.
  const content =
    (locale === 'bg' ? aboutContent.bg : aboutContent.en) ||
    aboutContent.en ||
    aboutContent.bg;

  return (
    <>
      <Navbar currentPath="/about" />

      <main className="page-shell section">
        <section className="about-content max-w-4xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
            <div className="md:col-span-1">
              <div className="relative h-80 md:h-full overflow-hidden">
                {portrait && (
                  <Image
                    src={portrait}
                    alt={t('portraitAlt')}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    style={{ objectFit: 'cover' }}
                  />
                )}
              </div>
            </div>

            <div className="md:col-span-2">
              {isLoading ? (
                <div className="flex justify-center py-12">
                  <div className="animate-spin rounded-full h-12 w-12 border-t border-b border-ink"></div>
                </div>
              ) : content ? (
                <div className="prose prose-lg max-w-none">
                  <ReactMarkdown>{content}</ReactMarkdown>
                </div>
              ) : (
                <p className="text-ink/60">{t('empty')}</p>
              )}
            </div>
          </div>

          <div className="cta-section text-center py-8">
            <h2 className="mb-6">{t('ctaTitle')}</h2>
            <div className="flex flex-col sm:flex-row justify-center gap-4">
              <Link
                href="/gallery"
                className="bg-ink text-white px-6 py-3 hover:opacity-80 transition-opacity"
              >
                {t('gallery')}
              </Link>
              <Link
                href="/shop"
                className="border border-ink text-ink px-6 py-3 hover:bg-ink hover:text-white transition-colors"
              >
                {t('shop')}
              </Link>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
