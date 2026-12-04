import {
  CustomerServiceOutlined,
  LoginOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Empty,
  Input,
  Modal,
  Pagination,
  Segmented,
  Select,
  Skeleton,
} from 'antd';
import { useEffect, useState } from 'react';

import { listBrands, searchProducts } from './api';
import { AuthModal } from './AuthModal';
import { CATEGORY_LABELS } from './categoryLabels';
import { navigate } from './navigation';
import { ProductCard } from './ProductCard';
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
            <span><strong>优选智购</strong><small>品质好物平台</small></span>
          </a>
          <nav className="site-nav" aria-label="主导航">
            <a className="is-active" href="#products">全部商品</a>
            <a href="#service">服务保障</a>
          </nav>
          <div className="site-actions">
            {session ? (
              <>
                <Button type="text" onClick={() => navigate('/orders')}>我的订单</Button>
                <Button type="text" onClick={() => navigate('/after-sales')}>售后服务</Button>
                <span className="user-name">{session.user.display_name || session.user.username}</span>
                <Button type="text" onClick={onLogout}>退出</Button>
              </>
            ) : (
              <>
                <Button type="text" icon={<LoginOutlined />} onClick={() => openAuth()}>
                  登录
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="intro-band">
          <div>
            <h1>选对好物，让日常更从容</h1>
            <p>汇集多品类优质商品，按需求清晰比较，价格与库存以实际下单页面为准。</p>
          </div>
          <Button type="primary" ghost icon={<CustomerServiceOutlined />} onClick={consult}>
            让导购帮我选
          </Button>
        </section>

        <section className="products-section" id="products">
          <div className="products-heading">
            <div>
              <h2>全部商品</h2>
              <p>根据使用场景和预算选择合适的商品</p>
            </div>
            <span>{loading ? '正在加载' : `共 ${total} 款商品`}</span>
          </div>

          <div className="product-toolbar">
            <Input.Search
              className="product-search"
              allowClear
              enterButton="搜索"
              placeholder="搜索商品名称、品牌或功能，例如：降噪耳机"
              onSearch={(value) => {
                setKeyword(value.trim());
                setPage(1);
              }}
            />
            <Select
              value={brand}
              options={[
                { label: '全部品牌', value: 'all' },
                ...brands.map((item) => ({ label: item, value: item })),
              ]}
              onChange={resetPage(setBrand)}
            />
            <Select
              value={priceRange}
              options={PRICE_OPTIONS}
              onChange={resetPage(setPriceRange)}
            />
            <Select
              value={sort}
              options={SORT_OPTIONS}
              onChange={resetPage(setSort)}
            />
          </div>

          <div className="category-filter" aria-label="按商品分类筛选">
            <Segmented<CategoryFilter>
              value={category}
              options={CATEGORY_OPTIONS}
              onChange={resetPage(setCategory)}
            />
          </div>

          {error ? (
            <Alert
              className="products-alert"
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
            <Empty description="没有找到符合条件的商品" />
          )}
        </section>

        <section className="service-strip" id="service">
          <div><strong>多品类精选</strong><span>覆盖日常高频需求</span></div>
          <div><strong>信息清晰</strong><span>规格与售后政策集中展示</span></div>
          <div><strong>导购协助</strong><span>按预算和使用场景推荐</span></div>
        </section>
      </main>

      <footer className="site-footer">商品信息仅供参考，具体规格、价格及售后政策以商品详情页和订单页面为准。</footer>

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
        title={selectedProduct?.name}
        footer={[
          <Button key="close" onClick={() => setSelectedProduct(null)}>关闭</Button>,
          <Button key="consult" type="primary" onClick={consult}>咨询导购</Button>,
        ]}
        onCancel={() => setSelectedProduct(null)}
        width={620}
      >
        {selectedProduct ? (
          <div className="product-detail">
            <p>{selectedProduct.description}</p>
            <dl>
              <div><dt>品牌</dt><dd>{selectedProduct.brand}</dd></div>
              <div><dt>商品分类</dt><dd>{CATEGORY_LABELS[selectedProduct.category]}</dd></div>
              <div><dt>适合人群</dt><dd>{selectedProduct.target_group || '通用'}</dd></div>
              <div>
                <dt>参考价</dt>
                <dd>
                  {selectedProduct.min_price !== null
                    ? `¥${selectedProduct.min_price.toLocaleString('zh-CN')} 起`
                    : '价格咨询'}
                </dd>
              </div>
            </dl>
            <h4>商品亮点</h4>
            <ul>{selectedProduct.highlights.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
