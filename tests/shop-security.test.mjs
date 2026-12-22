import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';

import {
  detectImageMagic,
  isAllowedImageUrl,
  parseEurInput,
  parseStockQty,
  validateArtworkPayload,
  validateSettingsPayload
} from '../netlify/lib/admin-validators.mts';
import {
  buildStripeSessionForm,
  computeServerShippingCents,
  parseMetadataItems,
  verifyStripeSignature
} from '../netlify/lib/stripe-utils.mts';
import { classifyReferrer, normalizeTrackedPath } from '../netlify/functions/track.mts';
import { eur, isSafeImageUrl, isSafeUrl } from '../public/js/core/dom.js';
import { computeShipping } from '../public/js/config/catalog.js';
import { FALLBACK_CATALOG } from '../public/js/config/catalog-fallback.js';

describe('1. Currency formatting & strict price/shipping validation', () => {
  it('formats floating-point euro arithmetic without precision noise', () => {
    assert.equal(eur(3 * 19.9), '59,70\u00A0€');
    assert.equal(eur(28), '28\u00A0€');
    assert.equal(eur(5.9), '5,90\u00A0€');
    assert.equal(eur(0), '0\u00A0€');
  });

  it('rejects malformed or negative amounts instead of silently clearing them', () => {
    assert.ok('error' in parseEurInput('-5', { label: 'Frais de port', minCents: 0 }));
    assert.ok('error' in parseEurInput('5,90 €', { label: 'Frais de port', minCents: 0 }));
    assert.ok('error' in parseEurInput('abc', { label: 'Prix A4', minCents: 100 }));
    assert.ok('error' in parseEurInput('0', { label: 'Prix A4', minCents: 100 }));
    assert.ok('error' in parseEurInput('0', { label: 'Seuil', minCents: 100 }));

    assert.deepEqual(parseEurInput('', { label: 'Prix A4', minCents: 100 }), { cents: null });
    assert.deepEqual(parseEurInput('0', { label: 'Frais de port', minCents: 0 }), { cents: 0 });
    assert.deepEqual(parseEurInput('5,90', { label: 'Frais de port', minCents: 0 }), { cents: 590 });
    assert.deepEqual(parseEurInput('19.90', { label: 'Prix A4', minCents: 100 }), { cents: 1990 });
  });

  it('validates stock quantities strictly', () => {
    assert.ok('error' in parseStockQty('-2'));
    assert.ok('error' in parseStockQty('1.5'));
    assert.deepEqual(parseStockQty('0'), { qty: 0 });
    assert.deepEqual(parseStockQty('12'), { qty: 12 });
    assert.deepEqual(parseStockQty(''), { qty: null });
  });

  it('matches server and client shipping rules identically and prevents accidental free shipping', () => {
    // Unconfigured shipping -> blocked server-side, marked unconfigured client-side
    const srvMissing = computeServerShippingCents(
      { shipping_fee_cents: null, free_shipping_threshold_cents: null },
      2800
    );
    assert.ok('error' in srvMissing);
    assert.equal(computeShipping({ shippingFee: null, freeShippingThreshold: null }, 28).configured, false);

    // Explicitly 0 -> free on both
    assert.deepEqual(
      computeServerShippingCents({ shipping_fee_cents: 0, free_shipping_threshold_cents: null }, 2800),
      { shippingCents: 0 }
    );
    assert.equal(computeShipping({ shippingFee: 0, freeShippingThreshold: null }, 28).shipping, 0);

    // Threshold 0 must NOT grant free shipping accidentally on either side
    assert.deepEqual(
      computeServerShippingCents({ shipping_fee_cents: 590, free_shipping_threshold_cents: 0 }, 2800),
      { shippingCents: 590 }
    );
    assert.equal(computeShipping({ shippingFee: 5.9, freeShippingThreshold: 0 }, 28).shipping, 5.9);

    // Threshold 80 EUR -> 5.90 below, 0 at/above
    assert.deepEqual(
      computeServerShippingCents({ shipping_fee_cents: 590, free_shipping_threshold_cents: 8000 }, 5000),
      { shippingCents: 590 }
    );
    assert.deepEqual(
      computeServerShippingCents({ shipping_fee_cents: 590, free_shipping_threshold_cents: 8000 }, 8000),
      { shippingCents: 0 }
    );
    assert.equal(computeShipping({ shippingFee: 5.9, freeShippingThreshold: 80 }, 80).shipping, 0);
  });

  it('rejects invalid settings payload with explicit error', () => {
    const res = validateSettingsPayload({
      contact_email: 'bonjour@opheb-atelier.fr',
      location: 'Loire (42)',
      shipping_fee_eur: '5,90 €'
    });
    assert.ok('error' in res);

    const zeroThresh = validateSettingsPayload({
      contact_email: 'bonjour@opheb-atelier.fr',
      location: 'Loire (42)',
      shipping_fee_eur: '5,90',
      free_shipping_threshold_eur: '0'
    });
    assert.ok('error' in zeroThresh);
  });
});

describe('2. Stripe signature verification & session metadata', () => {
  it('verifies valid HMAC-SHA256 webhook signature and rejects tampered/expired/empty ones', () => {
    const secret = 'whsec_unit_test_secret_value';
    const body = '{"type":"checkout.session.completed"}';
    const now = Math.floor(Date.now() / 1000);
    const sig = createHmac('sha256', secret).update(`${now}.${body}`, 'utf8').digest('hex');

    assert.equal(verifyStripeSignature(body, `t=${now},v1=${sig}`, secret), true);
    assert.equal(verifyStripeSignature(body + ' ', `t=${now},v1=${sig}`, secret), false);
    assert.equal(verifyStripeSignature(body, `t=${now - 1000},v1=${sig}`, secret), false);
    assert.equal(verifyStripeSignature(body, `t=,v1=${sig}`, secret), false);
    assert.equal(verifyStripeSignature(body, '', secret), false);
  });

  it('round-trips Stripe checkout metadata and sets 30-minute expires_at', () => {
    const before = Math.floor(Date.now() / 1000);
    const form = buildStripeSessionForm({
      origin: 'https://ophe-b-galerie.netlify.app',
      items: [
        {
          slug: 'summer-2026',
          title: 'Summer 2026',
          format_code: 'a4',
          format_label: 'A4',
          frame_code: 'oak',
          frame_label: 'Cadre chêne naturel',
          qty: 2,
          unit_price_cents: 3800
        }
      ],
      shippingCents: 590,
      freeThresholdCents: 8000
    });

    const exp = Number(form.get('expires_at'));
    assert.ok(exp >= before + 1790 && exp <= before + 1820);

    const meta = {};
    for (const [k, v] of form.entries()) {
      if (k.startsWith('metadata[')) meta[k.slice(9, -1)] = v;
    }
    const decoded = parseMetadataItems(meta);
    assert.equal(decoded.length, 1);
    assert.equal(decoded[0].slug, 'summer-2026');
    assert.equal(decoded[0].qty, 2);
    assert.equal(decoded[0].unit_price_cents, 3800);
  });
});

describe('3. Cookieless analytics referrer & path classification', () => {
  it('never misclassifies Netflix or Microsoft as social networks', () => {
    assert.equal(classifyReferrer('https://www.netflix.com/browse', 'ophe-b-galerie.netlify.app'), 'other');
    assert.equal(classifyReferrer('https://www.microsoft.com/fr-fr', 'ophe-b-galerie.netlify.app'), 'other');
    assert.equal(classifyReferrer('https://evilgoogle.com/', 'ophe-b-galerie.netlify.app'), 'other');

    assert.equal(classifyReferrer('https://l.instagram.com/', 'ophe-b-galerie.netlify.app'), 'instagram');
    assert.equal(classifyReferrer('https://www.google.fr/', 'ophe-b-galerie.netlify.app'), 'google');
    assert.equal(classifyReferrer('https://x.com/ophe_b', 'ophe-b-galerie.netlify.app'), 'social');
    assert.equal(classifyReferrer('https://t.co/abc123', 'ophe-b-galerie.netlify.app'), 'social');
    assert.equal(classifyReferrer('https://ophe-b-galerie.netlify.app/galerie.html', 'ophe-b-galerie.netlify.app'), 'direct');
    assert.equal(classifyReferrer('', 'ophe-b-galerie.netlify.app'), 'direct');
  });

  it('normalizes both pretty URLs and .html paths and rejects admin/invalid paths', () => {
    assert.equal(normalizeTrackedPath('/'), '/');
    assert.equal(normalizeTrackedPath('/index.html'), '/');
    assert.equal(normalizeTrackedPath('/galerie'), '/galerie.html');
    assert.equal(normalizeTrackedPath('/galerie/'), '/galerie.html');
    assert.equal(normalizeTrackedPath('/galerie.html'), '/galerie.html');
    assert.equal(normalizeTrackedPath('/atelier'), '/atelier.html');
    assert.equal(normalizeTrackedPath('/a-propos'), '/atelier.html');
    assert.equal(normalizeTrackedPath('/sur-mesure'), '/sur-mesure.html');
    assert.equal(normalizeTrackedPath('/personnalise'), '/sur-mesure.html');
    assert.equal(normalizeTrackedPath('/graphisme'), '/graphisme.html');
    assert.equal(normalizeTrackedPath('/graphisme.html'), '/graphisme.html');
    assert.equal(normalizeTrackedPath('/cgv'), '/cgv.html');
    assert.equal(normalizeTrackedPath('/oeuvres/summer-2026.html?foo=1'), '/oeuvres/summer-2026');
    assert.equal(normalizeTrackedPath('/oeuvres/summer-2026/'), '/oeuvres/summer-2026');
    assert.equal(normalizeTrackedPath('/admin'), null);
    assert.equal(normalizeTrackedPath('/commande-confirmee.html'), null);
    assert.equal(normalizeTrackedPath('/../../etc/passwd'), null);
  });
});

describe('4. Upload magic-byte & URL security guards', () => {
  it('accepts JPEG/PNG/WebP/AVIF magic headers and blocks SVG/HTML payloads', () => {
    assert.equal(detectImageMagic(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))?.mime, 'image/jpeg');
    assert.equal(detectImageMagic(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 0]))?.mime, 'image/png');
    assert.equal(detectImageMagic(new TextEncoder().encode('<svg onload=alert(1)></svg>')), null);
    assert.equal(detectImageMagic(new TextEncoder().encode('<html><body>xss</body></html>')), null);
  });

  it('blocks path traversal and untrusted image/link schemes', () => {
    const sb = 'https://zkqsokraeicxwomztrrv.supabase.co';
    assert.equal(isAllowedImageUrl('assets/artworks/summer-2026.jpg', sb), true);
    assert.equal(isAllowedImageUrl(`${sb}/storage/v1/object/public/artworks/test.jpg`, sb), true);
    assert.equal(isAllowedImageUrl(`${sb}/storage/v1/object/public/artworks/../secret.jpg`, sb), false);
    assert.equal(isAllowedImageUrl('https://evil.example/a.jpg', sb), false);

    assert.equal(isSafeImageUrl('assets/artworks/summer-2026.jpg'), true);
    assert.equal(isSafeImageUrl('assets/artworks/../secret.jpg'), false);
    assert.equal(isSafeUrl('javascript:alert(1)'), false);
    assert.equal(isSafeUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeUrl('https://www.instagram.com/ophe__b/'), true);

    const badArt = validateArtworkPayload(
      { title: 'Test', category: 'passe-partout', image_url: 'https://evil.example/x.jpg' },
      sb
    );
    assert.ok('error' in badArt);
  });

  it('accepts all 6 client artwork themes and rejects removed legacy slugs', () => {
    const sb = 'https://zkqsokraeicxwomztrrv.supabase.co';
    const expectedCats = ['villages', 'passe-partout', 'enfants', 'fetes', 'musique', 'solidaires'];
    for (const cat of expectedCats) {
      const res = validateArtworkPayload(
        { title: 'Test', category: cat, image_url: 'assets/artworks/chalmazel.jpg' },
        sb
      );
      assert.ok('data' in res, `category ${cat} should be accepted`);
    }

    for (const oldCat of ['musique-nature', 'pop', 'nature', 'sur-mesure']) {
      const legacy = validateArtworkPayload(
        { title: 'Test', category: oldCat, image_url: 'assets/artworks/chalmazel.jpg' },
        sb
      );
      assert.ok('error' in legacy, `legacy category ${oldCat} should be rejected`);
    }

    assert.equal(FALLBACK_CATALOG.artworks.length, 27);
    for (const art of FALLBACK_CATALOG.artworks) {
      assert.ok(expectedCats.includes(art.category), `fallback artwork ${art.id} has valid category ${art.category}`);
    }
  });
});
