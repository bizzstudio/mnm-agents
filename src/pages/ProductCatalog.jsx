import { useEffect, useState, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { FiSearch, FiPlus, FiMinus, FiShoppingCart, FiUser } from "react-icons/fi";
import { listProducts, listCategories } from "@/api/products";
import { useCart } from "@/context/CartContext";
import Loader from "@/components/common/Loader";
import Empty from "@/components/common/Empty";
import { DEFAULT_PRODUCT_IMAGE, getPrimaryProductImageUrl } from "@/utils/productImage";
import { PRICE_TIER_LABELS, OUT_OF_RANGE_LABELS, outOfRangeOf } from "@/utils/priceTiers";

const PRICE_STEP = 0.1;
const PAGE_SIZE = 60;
const SEARCH_DEBOUNCE_MS = 350;
const round2 = (n) => Math.round(Number(n) * 100) / 100;

const ProductCard = ({ product }) => {
  const { cart, addItem, updateQuantity, updateLinePrice } = useCart();
  const title = product.title?.he || product.title?.en || "—";
  const imageUrl = getPrimaryProductImageUrl(product) || DEFAULT_PRODUCT_IMAGE;

  const productId = String(product._id);
  const inCart = cart.items.find((i) => i.productId === productId);
  const quantity = inCart?.quantity || 0;

  const pricing = product.pricing || {};
  const hasRange = !!pricing.hasRange;
  // מוצר שאין לו מחיר כלל (לא מחיר קנייה ולא מחירון) — השרת פוסל הזמנה שלו,
  // ולכן אסור להציג אותו כ-₪0 עם כפתור הוספה פעיל.
  const unavailable = !!pricing.unavailable;
  const minP = Number(pricing.min || 0);
  const maxP = Number(pricing.max || 0);

  // selectedPrice משמש רק לפני הוספה לסל. אחרי שהמוצר בסל, מקור האמת הוא
  // cart.items[i].unitPrice, ושינויים בבקר מעדכנים אותו דרך updateLinePrice.
  const [selectedPrice, setSelectedPrice] = useState(
    hasRange || unavailable ? null : pricing.default ?? minP
  );

  // המחיר שמוצג בבקר: אם בסל - של הסל, אחרת ה-local state.
  const effectivePrice = inCart ? inCart.unitPrice : selectedPrice;

  // טיוטת הקלדה: מחרוזת כשהשדה במצב עריכה, null אחרת. מאפשרת להקליד ערך
  // ביניים (למשל "6" בדרך ל-"6.93") בלי שהשדה יקפוץ.
  const [draftPrice, setDraftPrice] = useState(null);
  const isEditingPrice = draftPrice !== null;
  const displayValue = isEditingPrice ? draftPrice : effectivePrice ?? "";

  // המחיר אינו נחתך לטווח: מחיר מחוץ לטווח מעביר את ההצעה לאישור מחיר.
  // רק רצפה של צעד אחד, כדי שהמינוס לא יגיע ל-0.
  const normalize = (v) => Math.max(PRICE_STEP, round2(v));
  const outOfRange = hasRange ? outOfRangeOf(effectivePrice, minP, maxP) : null;

  // עדכון מחיר: בסל → updateLinePrice של הקונטקסט; לפני הוספה → state מקומי
  const setPrice = (value) => {
    if (inCart) {
      updateLinePrice(productId, value);
    } else {
      setSelectedPrice(value);
    }
  };

  const handleMinus = () => {
    if (effectivePrice == null) {
      // לחיצה ראשונה על מינוס (רק במצב לפני הוספה) → התחלה מהמקס
      setPrice(maxP);
    } else {
      setPrice(normalize(effectivePrice - PRICE_STEP));
    }
  };

  const handlePlus = () => {
    if (effectivePrice == null) {
      setPrice(minP);
    } else {
      setPrice(normalize(effectivePrice + PRICE_STEP));
    }
  };

  const handleInput = (e) => {
    const raw = e.target.value;
    setDraftPrice(raw);
    // עדכון לייב של המחיר כשהערך חיובי, כדי שטוטאל הסל יתעדכן תוך כדי הקלדה.
    const v = parseFloat(raw);
    if (Number.isFinite(v) && v > 0) {
      setPrice(round2(v));
    }
  };

  const handlePriceFocus = (e) => {
    setDraftPrice(effectivePrice != null ? String(effectivePrice) : "");
    e.currentTarget.select();
  };

  const handlePriceBlur = () => {
    const v = parseFloat(draftPrice);
    if (Number.isFinite(v) && v > 0) {
      setPrice(normalize(v));
    }
    setDraftPrice(null);
  };

  const handlePriceKeyDown = (e) => {
    if (e.key === "Enter") e.currentTarget.blur();
  };

  const handleAdd = () => {
    if (unavailable) return;
    if (selectedPrice == null || !(selectedPrice > 0)) return; // safety
    addItem(product, { price: selectedPrice });
  };

  return (
    <div className="card p-3 flex flex-col">
      <div className="aspect-square bg-gray-100 rounded-xl mb-2 overflow-hidden flex items-center justify-center">
        <img
          src={imageUrl}
          alt={title}
          className="w-full h-full object-contain"
          loading="lazy"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
          }}
        />
      </div>

      <h3 className="font-semibold text-sm line-clamp-2 min-h-[2.5em]">{title}</h3>

      {/* תווית מחיר: טווח כאשר hasRange, אחרת מחיר יחיד */}
      {unavailable ? (
        <div className="mt-2 flex items-baseline gap-1.5">
          <span className="text-sm font-semibold text-gray-400">אין מחיר למוצר</span>
        </div>
      ) : hasRange ? (
        <div className="mt-2 flex flex-col gap-0.5 text-xs">
          <div className="flex justify-between">
            <span className="text-gray-500">מינ׳</span>
            <span className="font-semibold text-gray-700">₪{minP.toLocaleString()}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">מקס׳</span>
            <span className="font-semibold text-gray-700">₪{maxP.toLocaleString()}</span>
          </div>
        </div>
      ) : (
        <div className="mt-2 flex items-baseline gap-1.5">
          <span className="text-lg font-bold text-brand-dark">
            ₪{(pricing.default ?? minP).toLocaleString()}
          </span>
        </div>
      )}

      {/* בקר מחיר נשאר תמיד כאשר hasRange — גם לפני וגם אחרי שהמוצר בסל.
          לפני הוספה: עורך את selectedPrice המקומי.
          אחרי הוספה: עורך את unitPrice של השורה בסל ישירות. */}
      {hasRange && !unavailable && (
        <div
          className={`mt-2 flex items-center justify-between bg-white border-2 rounded-xl overflow-hidden h-10 ${
            outOfRange ? "border-amber-400" : "border-brand/30"
          }`}
        >
          <button
            type="button"
            onClick={handleMinus}
            aria-label="הפחת מחיר"
            className="w-10 h-full flex items-center justify-center text-brand-dark hover:bg-brand/10 active:scale-95 transition"
          >
            <FiMinus size={16} />
          </button>
          <input
            type="number"
            inputMode="decimal"
            step={PRICE_STEP}
            value={displayValue}
            placeholder="בחר מחיר"
            min={0}
            onChange={handleInput}
            onFocus={handlePriceFocus}
            onBlur={handlePriceBlur}
            onKeyDown={handlePriceKeyDown}
            className="w-full h-full text-center font-bold text-sm bg-transparent outline-none text-brand-dark placeholder:text-gray-400 placeholder:text-xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
          <button
            type="button"
            onClick={handlePlus}
            aria-label="הוסף מחיר"
            className="w-10 h-full flex items-center justify-center text-brand-dark hover:bg-brand/10 active:scale-95 transition"
          >
            <FiPlus size={16} />
          </button>
        </div>
      )}
      {outOfRange && (
        <p className="mt-1 text-[11px] font-semibold text-amber-700 leading-tight">
          {OUT_OF_RANGE_LABELS[outOfRange]}
        </p>
      )}

      {/* פעולה: כפתור הוספה כאשר המוצר לא בסל, בקר כמות כאשר כבר בפנים. */}
      {quantity === 0 ? (
        <button
          onClick={handleAdd}
          disabled={unavailable || (hasRange && selectedPrice == null)}
          className="mt-2 w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-brand text-white text-sm font-semibold h-10 hover:bg-brand-dark active:scale-[0.98] transition disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-brand"
        >
          <FiPlus size={16} />
          {unavailable
            ? "לא זמין"
            : hasRange && selectedPrice == null
              ? "בחר מחיר"
              : "הוסף לעגלה"}
        </button>
      ) : (
        <div className="mt-2 flex items-center justify-between bg-brand text-white rounded-xl shadow-sm overflow-hidden h-10">
          <button
            onClick={() => updateQuantity(productId, quantity - 1)}
            aria-label="הפחת"
            className="w-10 h-full flex items-center justify-center hover:bg-brand-dark active:scale-95 transition"
          >
            <FiMinus size={18} />
          </button>
          <input
            type="number"
            inputMode="numeric"
            value={quantity}
            min={0}
            onChange={(e) => updateQuantity(productId, e.target.value)}
            onClick={(e) => e.currentTarget.select()}
            className="w-full h-full text-center font-bold text-base bg-transparent outline-none text-white [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
          <button
            onClick={() => updateQuantity(productId, quantity + 1)}
            aria-label="הוסף"
            className="w-10 h-full flex items-center justify-center hover:bg-brand-dark active:scale-95 transition"
          >
            <FiPlus size={18} />
          </button>
        </div>
      )}
    </div>
  );
};

const ProductCatalog = () => {
  const { cart, activeMainCustomerId, totals, setPriceTier: rememberCartTier } = useCart();
  const [search, setSearch] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [category, setCategory] = useState("");
  const [products, setProducts] = useState([]);
  const [priceTier, setPriceTier] = useState("");
  const [loadError, setLoadError] = useState("");
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const sentinelRef = useRef(null);
  // מזהה הבקשה האחרונה: תשובה ישנה (למשל של הלקוח הקודם) לא דורסת את החדשה.
  const requestSeq = useRef(0);

  const fetch = useCallback(
    async (q, cat) => {
      const seq = ++requestSeq.current;
      setLoading(true);
      setLoadingMore(false);
      setMoreFailed(false);
      try {
        const res = await listProducts({
          q,
          category: cat || undefined,
          mainCustomerId: activeMainCustomerId || undefined,
          page: 1,
          limit: PAGE_SIZE,
        });
        if (seq !== requestSeq.current) return;
        setProducts(res?.data || []);
        setPage(1);
        setPages(res?.pages || 1);
        setTotal(res?.total || 0);
        setPriceTier(res?.priceTier || "");
        if (res?.priceTier) rememberCartTier(activeMainCustomerId, res.priceTier);
        setLoadError("");
      } catch (err) {
        if (seq !== requestSeq.current) return;
        setProducts([]);
        setPage(1);
        setPages(1);
        setTotal(0);
        setPriceTier("");
        // 403 = הלקוח שייך למחירון שאינו פתוח לסוכן. מציגים את הסיבה במקום
        // "לא נמצאו מוצרים", שהיה מטעה.
        const msg = err?.response?.data?.message;
        setLoadError(typeof msg === "object" ? msg.he || msg.en : msg || "");
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    },
    // rememberCartTier מוגדרת מחדש בכל רינדור של הקונטקסט; אם תיכנס לתלויות
    // הקטלוג ייטען שוב ושוב.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeMainCustomerId]
  );

  useEffect(() => {
    fetch(submitted, category);
  }, [fetch, submitted, category]);

  // חיפוש תוך כדי הקלדה: בנייד אין כפתור חיפוש, וסוכן שלא לחץ Enter ראה את
  // הקטלוג הלא-מסונן כשהמילה כתובה בשדה.
  useEffect(() => {
    const t = setTimeout(() => setSubmitted(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [search]);

  // העמוד הבא מתווסף לרשימה. חיפוש / קטגוריה / לקוח חדשים מקדמים את requestSeq,
  // ולכן תשובה של הסינון הקודם נזרקת.
  const loadMore = useCallback(async () => {
    const seq = requestSeq.current;
    const next = page + 1;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const res = await listProducts({
        q: submitted,
        category: category || undefined,
        mainCustomerId: activeMainCustomerId || undefined,
        page: next,
        limit: PAGE_SIZE,
      });
      if (seq !== requestSeq.current) return;
      setProducts((prev) => {
        const seen = new Set(prev.map((p) => p._id));
        return [...prev, ...(res?.data || []).filter((p) => !seen.has(p._id))];
      });
      setPage(next);
      setPages(res?.pages || next);
    } catch {
      if (seq === requestSeq.current) setMoreFailed(true);
    } finally {
      if (seq === requestSeq.current) setLoadingMore(false);
    }
  }, [page, submitted, category, activeMainCustomerId]);

  // טעינת המשך אוטומטית בגלילה. אחרי כשל עוצרים ומציגים כפתור "נסה שוב".
  const hasMore = page < pages;
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loading || loadingMore || moreFailed) return undefined;
    const observer = new IntersectionObserver(
      (entries) => entries[0].isIntersecting && loadMore(),
      { rootMargin: "600px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, moreFailed, loadMore]);

  useEffect(() => {
    let alive = true;
    listCategories(activeMainCustomerId || undefined)
      .then((c) => alive && setCategories(Array.isArray(c) ? c : []))
      .catch(() => alive && setCategories([]));
    return () => {
      alive = false;
    };
  }, [activeMainCustomerId]);

  // קטגוריה שנבחרה ללקוח אחד עלולה לא להתקיים במחירון של הלקוח הבא ("מיוחד").
  useEffect(() => {
    setCategory("");
  }, [activeMainCustomerId]);

  if (!activeMainCustomerId) {
    return (
      <div className="p-6 max-w-md mx-auto">
        <div className="card p-6 text-center">
          <FiUser size={36} className="mx-auto text-brand-light mb-3" />
          <h2 className="font-bold text-lg mb-2">בחר לקוח</h2>
          <p className="text-sm text-gray-500 mb-4">
            בחר לקוח לפני שתעבור לקטלוג.
          </p>
          <Link to="/customers" className="btn-primary inline-flex">
            לבחירת לקוח
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 py-4 max-w-7xl mx-auto">
      <div className="sticky top-[64px] sm:top-[68px] z-20 bg-gray-50 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3 border-b border-gray-200">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(search.trim());
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <FiSearch className="absolute end-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="חיפוש מוצר / ברקוד"
              className="field pe-10"
            />
          </div>
          <select
            value={category}
            onChange={(e) => {
              // המלל שכבר הוקלד חל מיד יחד עם הקטגוריה, בלי להמתין להשהיה
              setSubmitted(search.trim());
              setCategory(e.target.value);
            }}
            className="field max-w-[180px]"
          >
            <option value="">כל הקטגוריות</option>
            {categories.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name?.he || c.name?.en || c.slug}
              </option>
            ))}
          </select>
        </form>
        {priceTier && (
          <p className="mt-2 text-xs text-gray-500">
            מחירון: <span className="font-semibold text-gray-700">{PRICE_TIER_LABELS[priceTier]}</span>
            {!loading && ` · ${total.toLocaleString()} מוצרים`}
          </p>
        )}
        {/* הסל הוא עריכה של הצעה קיימת — שלא ייראה כמו הצעה חדשה לאותו לקוח */}
        {cart.editingOrderId && (
          <p className="mt-1 text-xs font-semibold text-amber-700">
            עריכת הצעת מחיר #{cart.editingQuoteNumber || ""} — השמירה תעדכן אותה ולא תפתח הצעה חדשה
          </p>
        )}
      </div>

      {loading ? (
        <Loader />
      ) : loadError ? (
        <div className="mt-4 rounded-xl bg-danger/10 text-danger-dark px-4 py-3 text-sm font-medium">
          {loadError}
        </div>
      ) : products.length === 0 ? (
        <Empty title="לא נמצאו מוצרים" />
      ) : (
        <div className="pt-4 pb-24">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {products.map((p) => (
              <ProductCard key={p._id} product={p} />
            ))}
          </div>
          {hasMore && (
            <div ref={sentinelRef} className="py-6 text-center text-sm text-gray-500">
              {moreFailed ? (
                <button type="button" onClick={loadMore} className="btn-primary inline-flex">
                  הטעינה נכשלה — נסה שוב
                </button>
              ) : (
                "טוען מוצרים נוספים…"
              )}
            </div>
          )}
        </div>
      )}

      {totals.count > 0 && (
        <Link
          to="/cart"
          className="fixed bottom-24 inset-x-4 sm:inset-x-auto sm:end-6 z-20 btn-primary shadow-2xl sm:max-w-md"
        >
          <FiShoppingCart />
          <span className="truncate">
            צפייה בסל ({totals.count}) — ₪{totals.total.toLocaleString()}
          </span>
        </Link>
      )}
    </div>
  );
};

export default ProductCatalog;
