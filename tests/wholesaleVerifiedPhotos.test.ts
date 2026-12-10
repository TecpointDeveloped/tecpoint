import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { approvedCatalogProducts } from '../src/lib/catalog';
import { wholesaleCatalog, filterWholesaleCatalog } from '../src/lib/wholesaleCatalog';
import { decodeCatalog, getProductDetail } from '../src/lib/wholesale-ui/catalogData';
import { prepareCatalog } from '../src/lib/wholesale-ui/prepareCatalog';
import { verifiedWholesalePhotos } from '../src/lib/wholesale-ui/verifiedProductPhotos';

const skus = ['HG-16350', 'KR20121', 'HG-14492'];
const expectedPhoto = (sku: string) => sku === 'HG-14492'
  ? '/tecpoint-catalog-ui/images/products/HG-14492-white-background.jpg'
  : `/images/products/retail-audit-09dic/${sku}.png`;

test('the exact wholesale SKUs replace the old primary, thumbnail and gallery, including admin legacy fields', () => {
  const source = approvedCatalogProducts(false, false).map(product => skus.includes(product.sku) ? {
    ...product,
    extradata: { ...product.extradata, wholesaleImage: '/old-photo.webp', wholesaleThumbnail: '/old-thumbnail.webp' },
  } : product);
  const wholesale = wholesaleCatalog(source);
  const packed = decodeCatalog(prepareCatalog(wholesale));
  for (const sku of skus) {
    const image = expectedPhoto(sku);
    const [product] = filterWholesaleCatalog(wholesale, { search: sku });
    assert.equal(product.sku, sku);
    assert.ok(product.stock > 0 && Number(product.price) > 0);
    assert.ok(existsSync(`public${image}`));
    assert.equal(product.image, image);
    assert.equal(product.thumbnail, image);
    assert.deepEqual(product.gallery, [image]);
    const card = packed.find(product => product.sku === sku)!;
    assert.equal(card.image, image);
    assert.equal(card.thumbnailLarge, image);
    assert.deepEqual(card.gallery, [image]);
  }
  assert.equal(verifiedWholesalePhotos('HG-15378'), undefined);
});

test('opening a corrected detail cannot restore photos from a stale response', async (context) => {
  context.mock.method(globalThis, 'fetch', async (url: string) => {
    const sku = new URL(url, 'https://tecpoint.ws').searchParams.get('search');
    return new Response(JSON.stringify({ products: [{ sku, gallery: ['/old-photo.webp'] }] }));
  });
  const products = decodeCatalog({ columns: ['sku', 'image', 'thumbnail'], rows: skus.map(sku => [sku, '/old-photo.webp', '/old-thumbnail.webp']), details: [] });
  for (const product of products) {
    const detail = await getProductDetail(product);
    assert.deepEqual(detail.gallery, [expectedPhoto(product.sku)]);
  }
});
