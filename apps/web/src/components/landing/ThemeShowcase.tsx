'use client';

import { useState } from 'react';
import { Leaf } from 'lucide-react';
import { readableTextOn } from '@renza/shared/color';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { cn } from '@/lib/cn';
import { DosaPlate } from './art/FoodArt';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';

const presets = [
  { name: 'Saffron', primary: '#9A3412', background: '#FFFBF5', text: '#3B2414' },
  { name: 'Lagoon', primary: '#0E7490', background: '#F5FEFF', text: '#0F172A' },
  { name: 'Curry leaf', primary: '#166534', background: '#F7FEE7', text: '#14240F' },
  { name: 'Plum', primary: '#6B21A8', background: '#FCF8FF', text: '#2A1038' },
  { name: 'Charcoal', primary: '#1F2937', background: '#FFFFFF', text: '#111827' },
] as const;

const radii = { Square: '4px', Soft: '12px', Round: '999px' } as const;
type Radius = keyof typeof radii;

/** Live recolour demo: the same controls a restaurant's theme editor has, on a sample dish card. */
export function ThemeShowcase() {
  const [preset, setPreset] = useState<(typeof presets)[number]>(presets[0]);
  const [primary, setPrimary] = useState<string>(presets[0].primary);
  const [radius, setRadius] = useState<Radius>('Soft');
  const onPrimary = readableTextOn(primary);

  return (
    <section aria-labelledby="theme-title" className="bg-surface py-20 sm:py-28">
      <Reveal className="mx-auto grid max-w-6xl items-center gap-14 px-4 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:px-8">
        <div>
          <SectionHeading
            id="theme-title"
            title="Your colours, not ours"
            lead="Each restaurant's site uses its own colours, fonts and button style. Try it on the sample card."
          />
          <div data-reveal className="mt-8 space-y-6">
            <div>
              <p className="text-sm font-medium text-ink">Theme</p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Theme presets">
                {presets.map((p) => (
                  <Button
                    key={p.name}
                    size="sm"
                    variant="outline"
                    aria-pressed={preset.name === p.name}
                    onClick={() => {
                      setPreset(p);
                      setPrimary(p.primary);
                    }}
                    className={cn(preset.name === p.name && 'border-ink ring-1 ring-ink')}
                    leftIcon={
                      <span className="size-3.5 rounded-full" style={{ background: p.primary }} />
                    }
                  >
                    {p.name}
                  </Button>
                ))}
              </div>
            </div>
            <ColorPicker
              label="Primary colour"
              value={primary}
              onChange={setPrimary}
              contrastWith={preset.background}
              className="max-w-xs"
            />
            <div>
              <p className="text-sm font-medium text-ink">Buttons</p>
              <div className="mt-2 flex gap-2" role="group" aria-label="Button shape">
                {(Object.keys(radii) as Radius[]).map((r) => (
                  <Button
                    key={r}
                    size="sm"
                    variant={r === radius ? 'primary' : 'outline'}
                    aria-pressed={r === radius}
                    onClick={() => setRadius(r)}
                  >
                    {r}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div
          data-reveal
          aria-label="Sample restaurant card"
          role="img"
          className="mx-auto w-full max-w-md"
        >
          <div
            className="overflow-hidden rounded-3xl shadow-[0_30px_60px_-24px_rgb(15_23_42/0.35)] ring-1 ring-black/5 transition-colors duration-300"
            style={{ background: preset.background, color: preset.text }}
          >
            <div
              className="px-6 pb-6 pt-7 transition-colors duration-300"
              style={{ background: primary, color: onPrimary }}
            >
              <p className="font-heading text-2xl font-extrabold">Spice Garden</p>
              <p className="mt-1 text-sm opacity-90">Breakfast till noon, meals all day</p>
            </div>
            <div className="flex gap-5 p-6">
              <DosaPlate className="size-28 shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="inline-flex size-4 items-center justify-center rounded-sm border-2 border-green-700">
                    <Leaf className="size-2.5 text-green-700" aria-hidden />
                  </span>
                  <p className="font-heading text-lg font-bold">Masala Dosa</p>
                </div>
                <p className="mt-1 text-sm opacity-75">
                  Crisp rice crêpe, potato masala, coconut and tomato chutney.
                </p>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <p className="text-lg font-bold">₹120</p>
                  <span
                    className="px-5 py-2 text-sm font-semibold transition-all duration-300"
                    style={{ background: primary, color: onPrimary, borderRadius: radii[radius] }}
                  >
                    Add to order
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
