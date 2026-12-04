import {
  ArrowRightOutlined,
  CustomerServiceOutlined,
  LoginOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Empty,
  Input,
  Modal,
  Pagination,
  Select,
  Skeleton,
} from 'antd';
import { useEffect, useState } from 'react';

import { listBrands, searchProducts } from './api';
import { AuthModal } from './AuthModal';
import { CATEGORY_LABELS } from './categoryLabels';
import { navigate } from './navigation';
import { ProductCard } from './ProductCard';
import { ProductVisual } from './ProductVisual';
import type { AuthSession, Product, ProductCategory } from './types';

type CategoryFilter = ProductCategory | 'all';
type SortValue = 'recommended' | 'price_asc' | 'price_desc' | 'newest';

const CATEGORY_OPTIONS: Array<{ label: string; value: CategoryFilter }> = [
  { label: '全部', value: 'all' },
  { label: '数码影音', value: 'digital' },
  { label: '家用电器', value: 'appliance' },
  { label: '美妆个护', value: 'beauty' },
  { label: '母婴亲子', value: 'maternal' },
];

const PRICE_OPTIONS = [
  { label: '全部价格', value: 'all' },
  { label: '100 元以内', value: '0-100' },
  { label: '100-300 元', value: '100-300' },
  { label: '300-1000 元', value: '300-1000' },
  { label: '1000 元以上', value: '1000-' },
];

const SORT_OPTIONS = [
  { label: '综合排序', value: 'recommended' },
  { label: '价格从低到高', value: 'price_asc' },
  { label: '价格从高到低', value: 'price_desc' },
  { label: '最新上架', value: 'newest' },
];

interface HomePageProps {
  session: AuthSession | null;
  initialAuthOpen?: boolean;
  onAuthenticated: (session: AuthSession) => void;
  onLogout: () => void;
  onConsult: () => void;
}

function parsePriceRange(value: string): { min?: number; max?: number } {
  if (value === 'all') return {};
  if (value.endsWith('-')) return { min: Number(value.slice(0, -1)) };
  const [min, max] = value.split('-').map(Number);
  return { min, max };
}

function formatPrice(value: number | null): string {
  return value !== null ? `¥${value.toLocaleString('zh-CN')}` : '价格咨询';
}

export function HomePage({
  session,
  initialAuthOpen = false,
  onAuthenticated,
  onLogout,
  onConsult,
}: HomePageProps) {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [keyword, setKeyword] = useState('');
  const [brand, setBrand] = useState('all');
  const [priceRange, setPriceRange] = useState('all');
  const [sort, setSort] = useState<SortValue>('recommended');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(12);
  const [products, setProducts] = useState<Product[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(initialAuthOpen);
  const [consultAfterLogin, setConsultAfterLogin] = useState(initialAuthOpen);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listBrands(controller.signal)
      .then(setBrands)
      .catch(() => setBrands([]));
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const price = parsePriceRange(priceRange);
    searchProducts(
      {
        keyword: keyword || undefined,
        category,
        brand: brand === 'all' ? undefined : brand,
        min_price: price.min,
        max_price: price.max,
        sort,
        page,
        page_size: pageSize,
      },
      controller.signal,
    )
      .then((result) => {
        setProducts(result.items);
        setTotal(result.total);
      })
      .catch((reason) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setError(reason instanceof Error ? reason.message : '商品加载失败');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [brand, category, keyword, page, pageSize, priceRange, reloadKey, sort]);

  const featured = products[0] ?? null;

  function openAuth(continueToAdvisor = false) {
    setConsultAfterLogin(continueToAdvisor);
    setAuthOpen(true);
  }

  function consult() {
    if (session) {
      onConsult();
      return;
    }
    openAuth(true);
  }

  function authenticated(nextSession: AuthSession) {
    onAuthenticated(nextSession);
    setAuthOpen(false);
    if (consultAfterLogin) onConsult();
    setConsultAfterLogin(false);
  }

  function resetPage<T>(setter: (value: T) => void) {
    return (value: T) => {
      setter(value);
      setPage(1);
    };
  }

  return (
    <div className="page-shell">
      <header className="site-header">
        <div className="site-header__inner">
          <a className="brand" href="/" aria-label="优选智购首页">
            <span className="brand__mark"><SafetyCertificateOutlined /></span>
            <span className="brand__text">
              <strong>优选智购</strong>
              <small>CURATED GOODS</small>
            </span>
          </a>
          <nav className="site-nav" aria-label="主导航">
            <a className="is-active" href="#products">精选商品</a>
            <a href="#service">服务理念</a>
          </nav>
          <div className="site-actions">
            {session ? (
              <>
                <Button type="text" onClick={() => navigate('/orders')}>订单</Button>
                <Button type="text" onClick={() => navigate('/after-sales')}>售后</Button>
                <span className="user-chip"><UserOutlined />{session.user.display_name || session.user.username}</span>
                <Button type="text" onClick={onLogout}>退出</Button>
              </>
            ) : (
              <Button className="login-button" type="text" icon={<LoginOutlined />} onClick={() => openAuth()}>
                登录
              </Button>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero__copy">
            <span className="eyebrow">CURATED FOR EVERYDAY</span>
            <h1>把日常，<br /><em>选得更好。</em></h1>
            <p>
              从数码到家居，从个护到母婴。我们替你先看一遍，
              再用更清楚的方式，帮你找到真正适合的那一件。
            </p>
            <div className="hero__actions">
              <Button type="primary" size="large" icon={<CustomerServiceOutlined />} onClick={consult}>
                让导购帮我选
                <ArrowRightOutlined />
              </Button>
              <a className="hero__link" href="#products">浏览全部商品</a>
            </div>
            <div className="hero__meta">
              <span><strong>{total || 12}</strong> 件精选</span>
              <span><strong>04</strong> 个品类</span>
              <span><strong>1:1</strong> 专属建议</span>
            </div>
          </div>

          <div className="hero__visual">
            <span className="hero-orbit hero-orbit--one" />
            <span className="hero-orbit hero-orbit--two" />
            {featured ? (
              <article className="hero-feature">
                <ProductVisual
                  name={featured.name}
                  brand={featured.brand}
                  category={featured.category}
                  imageUrl={featured.image_url}
                  size="hero"
                />
                <div className="hero-feature__info">
                  <span className="eyebrow">EDITOR'S PICK</span>
                  <h2>{featured.name}</h2>
                  <p>{featured.brand} · {CATEGORY_LABELS[featured.category]}</p>
                  <div>
                    <strong>{formatPrice(featured.min_price)}</strong>
                    <Button type="text" onClick={() => setSelectedProduct(featured)}>
                      查看 <ArrowRightOutlined />
                    </Button>
                  </div>
                </div>
              </article>
            ) : (
              <div className="hero-feature hero-feature--placeholder">
                <span className="eyebrow">EDITOR'S PICK</span>
                <p>正在为你挑选今日好物。</p>
              </div>
            )}
            <span className="hero-note">EST. 2026 — SELECTED OBJECTS</span>
          </div>
        </section>

        <section className="catalog" id="products">
          <div className="section-head">
            <div>
              <span className="eyebrow">THE COLLECTION</span>
              <h2>全部商品</h2>
            </div>
            <span className="section-count">{loading ? '载入中' : `${total} 件商品`}</span>
          </div>

          <div className="catalog-toolbar">
            <Input.Search
              className="catalog-search"
              allowClear
              enterButton={<SearchOutlined />}
              placeholder="搜索商品、品牌或功能，例如：降噪耳机"
              onSearch={(value) => {
                setKeyword(value.trim());
                setPage(1);
              }}
            />
            <Select
              className="filter-select"
              value={brand}
              options={[
                { label: '全部品牌', value: 'all' },
                ...brands.map((item) => ({ label: item, value: item })),
              ]}
              onChange={resetPage(setBrand)}
            />
            <Select
              className="filter-select"
              value={priceRange}
              options={PRICE_OPTIONS}
              onChange={resetPage(setPriceRange)}
            />
            <Select
              className="filter-select"
              value={sort}
              options={SORT_OPTIONS}
              onChange={resetPage(setSort)}
            />
          </div>

          <div className="category-tabs" aria-label="按商品分类筛选">
            {CATEGORY_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={category === option.value ? 'category-tab is-active' : 'category-tab'}
                onClick={() => {
                  setCategory(option.value);
                  setPage(1);
                }}
              >
                {option.label}
              </button>
            ))}
          </div>

          {error ? (
            <Alert
              className="catalog-alert"
              type="error"
              showIcon
              message="商品加载失败"
              description={error}
              action={<Button onClick={() => setReloadKey((value) => value + 1)}>重新加载</Button>}
            />
          ) : null}

          {loading ? (
            <div className="product-grid" aria-label="商品加载中">
              {Array.from({ length: 6 }, (_, index) => (
                <div className="product-skeleton" key={index}><Skeleton active /></div>
              ))}
            </div>
          ) : products.length ? (
            <>
              <div className="product-grid">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} onView={setSelectedProduct} />
                ))}
              </div>
              <div className="product-pagination">
                <Pagination
                  current={page}
                  pageSize={pageSize}
                  total={total}
                  showSizeChanger={false}
                  onChange={setPage}
                />
              </div>
            </>
          ) : (
            <div className="catalog-empty">
              <Empty description="没有找到符合条件的商品" />
              <span>换一个关键词，或者让导购帮你找。</span>
            </div>
          )}
        </section>

        <section className="service-strip" id="service">
          <div className="service-intro">
            <span className="eyebrow">WHY SHOPMATE</span>
            <h2>少一点选择困难，<br />多一点确定感。</h2>
          </div>
          <div className="service-items">
            <div>
              <span className="service-index">01</span>
              <strong>精选而非堆砌</strong>
              <p>每个品类只保留真正值得比较的选项，减少无效浏览。</p>
            </div>
            <div>
              <span className="service-index">02</span>
              <strong>信息可追溯</strong>
              <p>商品说明、保修与退换货政策集中呈现，建议有据可查。</p>
            </div>
            <div>
              <span className="service-index">03</span>
              <strong>1:1 导购协助</strong>
              <p>按预算、场景和偏好组合建议，也可以直接处理售后。</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <strong>优选智购</strong>
            <span>CURATED GOODS · EST. 2026</span>
          </div>
          <p>商品信息仅供参考，具体规格、价格及售后政策以商品详情页和订单页面为准。</p>
          <div className="footer-links">
            <a href="#products">全部商品</a>
            <a href="#service">服务理念</a>
            <button type="button" onClick={() => navigate('/orders')}>我的订单</button>
            <button type="button" onClick={() => navigate('/after-sales')}>售后服务</button>
          </div>
        </div>
      </footer>

      <AuthModal
        open={authOpen}
        onCancel={() => {
          setAuthOpen(false);
          setConsultAfterLogin(false);
        }}
        onSuccess={authenticated}
      />

      <Modal
        open={selectedProduct !== null}
        title={null}
        footer={null}
        width={920}
        className="product-modal"
        onCancel={() => setSelectedProduct(null)}
        destroyOnHidden
      >
        {selectedProduct ? (
          <div className="product-modal__layout">
            <ProductVisual
              name={selectedProduct.name}
              brand={selectedProduct.brand}
              category={selectedProduct.category}
              imageUrl={selectedProduct.image_url}
              size="lg"
            />
            <div className="product-modal__info">
              <span className="eyebrow">
                {selectedProduct.brand} · {CATEGORY_LABELS[selectedProduct.category]}
              </span>
              <h2>{selectedProduct.name}</h2>
              <p>{selectedProduct.description}</p>
              <dl>
                <div><dt>适合人群</dt><dd>{selectedProduct.target_group || '通用'}</dd></div>
                <div><dt>参考价</dt><dd>{formatPrice(selectedProduct.min_price)} 起</dd></div>
              </dl>
              <h4>商品亮点</h4>
              <ul>
                {selectedProduct.highlights.map((item) => <li key={item}>{item}</li>)}
              </ul>
              <div className="product-modal__actions">
                <Button type="primary" size="large" onClick={() => {
                  setSelectedProduct(null);
                  consult();
                }}>
                  咨询导购
                </Button>
                <Button size="large" onClick={() => setSelectedProduct(null)}>关闭</Button>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
