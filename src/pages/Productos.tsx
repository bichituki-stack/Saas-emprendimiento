import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CircleDollarSign,
  Package,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { PageHeader } from '../components/Layout';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  IconButton,
  Input,
  LoadingBlock,
  Modal,
  Switch,
  TextArea,
  cn,
  useToast,
} from '../components/ui';
import { api } from '../lib/api';
import { useApiData } from '../lib/useApiData';
import { centsToInput, formatMoney, formatPct, marginPct, parseMoneyInput } from '../lib/money';
import type { Product } from '../lib/types';

interface FormState {
  name: string;
  category: string;
  description: string;
  cost: string;
  price: string;
  active: boolean;
}

const EMPTY_FORM: FormState = {
  name: '',
  category: '',
  description: '',
  cost: '',
  price: '',
  active: true,
};

function ProductModal({
  open,
  product,
  categories,
  onClose,
  onSaved,
}: {
  open: boolean;
  product: Product | null;
  categories: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { push } = useToast();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      product
        ? {
            name: product.name,
            category: product.category,
            description: product.description ?? '',
            cost: centsToInput(product.costCents),
            price: centsToInput(product.priceCents),
            active: product.active,
          }
        : EMPTY_FORM,
    );
  }, [open, product]);

  const costCents = parseMoneyInput(form.cost) ?? 0;
  const priceCents = parseMoneyInput(form.price) ?? 0;
  const profit = priceCents - costCents;
  const margin = marginPct(priceCents, costCents);

  const submit = async () => {
    const nextErrors: Record<string, string> = {};
    if (form.name.trim().length < 2) nextErrors.name = 'Escribe un nombre de al menos 2 letras.';
    if (parseMoneyInput(form.price) === null || priceCents <= 0) nextErrors.price = 'Indica un precio de venta mayor a cero.';
    if (parseMoneyInput(form.cost) === null) nextErrors.cost = 'Indica el costo de producción (puede ser 0).';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        category: form.category.trim() || 'General',
        costCents,
        priceCents,
        active: form.active,
      };
      if (product) await api.updateProduct(product.id, payload);
      else await api.createProduct(payload);
      push(product ? 'Producto actualizado' : 'Producto agregado', 'success', form.name.trim());
      onSaved();
      onClose();
    } catch (cause) {
      push(cause instanceof Error ? cause.message : 'No se pudo guardar el producto.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={product ? 'Editar producto' : 'Nuevo producto'}
      description="El costo es lo que te cuesta producirlo o comprarlo. El margen se calcula solo."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={() => void submit()} loading={saving}>
            {product ? 'Guardar cambios' : 'Agregar producto'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Nombre" error={errors.name}>
          <Input
            value={form.name}
            onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
            placeholder="Hamburguesa clásica"
            invalid={Boolean(errors.name)}
            autoFocus
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Categoría" hint="Opcional">
            <Input
              value={form.category}
              onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
              placeholder="Hamburguesas"
              list="product-categories"
            />
            <datalist id="product-categories">
              {categories.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </Field>
          <Field label="Estado">
            <div className="flex h-[42px] items-center gap-2.5 rounded-xl border border-line px-3">
              <Switch
                checked={form.active}
                onChange={(next) => setForm((current) => ({ ...current, active: next }))}
                label="Producto activo"
              />
              <span className="text-[12.5px] text-ink-soft">
                {form.active ? 'Activo · se puede vender' : 'Inactivo · oculto en la calculadora'}
              </span>
            </div>
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Costo de producción" error={errors.cost} hint="Por unidad">
            <Input
              value={form.cost}
              onChange={(event) => setForm((current) => ({ ...current, cost: event.target.value }))}
              placeholder="28.00"
              prefix="$"
              inputMode="decimal"
              invalid={Boolean(errors.cost)}
            />
          </Field>
          <Field label="Precio de venta" error={errors.price} hint="Al público">
            <Input
              value={form.price}
              onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))}
              placeholder="65.00"
              prefix="$"
              inputMode="decimal"
              invalid={Boolean(errors.price)}
            />
          </Field>
        </div>

        <div className="rounded-xl border border-line bg-canvas/60 p-3.5">
          <p className="mb-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
            Cálculo automático
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-[11px] text-muted">Ganancia por unidad</p>
              <p
                className={cn(
                  'num text-lg font-semibold',
                  profit >= 0 ? 'text-positive' : 'text-negative',
                )}
              >
                {formatMoney(profit)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted">Margen sobre el precio</p>
              <p
                className={cn(
                  'num text-lg font-semibold',
                  margin >= 0 ? 'text-positive' : 'text-negative',
                )}
              >
                {formatPct(margin)}
              </p>
            </div>
          </div>
          {priceCents > 0 && profit < 0 ? (
            <p className="mt-2 text-[11.5px] font-medium text-negative">
              Estás vendiendo por debajo del costo. Revisa las cantidades.
            </p>
          ) : null}
        </div>

        <Field label="Descripción" optional>
          <TextArea
            value={form.description}
            onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
            placeholder="Con queso, cebolla y tocino…"
            rows={2}
            maxLength={240}
          />
        </Field>
      </div>
    </Modal>
  );
}

export default function Productos() {
  const { push } = useToast();
  const { data, loading, error, reload } = useApiData('products-all', () => api.products(true));
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(true);
  const [category, setCategory] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const products = data?.items ?? [];
  const categories = useMemo(
    () => Array.from(new Set(products.map((product) => product.category))).sort((a, b) => a.localeCompare(b, 'es')),
    [products],
  );

  const visible = products.filter((product) => {
    if (!showInactive && !product.active) return false;
    if (category !== 'all' && product.category !== category) return false;
    if (search.trim() && !product.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });

  const activeProducts = products.filter((product) => product.active);
  const averageMargin =
    activeProducts.length > 0
      ? activeProducts.reduce((sum, product) => sum + product.marginPct, 0) / activeProducts.length
      : 0;

  const toggleActive = async (product: Product) => {
    try {
      await api.updateProduct(product.id, { active: !product.active });
      push(product.active ? 'Producto desactivado' : 'Producto activado', 'info', product.name);
      reload();
    } catch (cause) {
      push(cause instanceof Error ? cause.message : 'No se pudo cambiar el estado.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      const result = await api.deleteProduct(deleting.id);
      push(
        result.deleted ? 'Producto eliminado' : 'Producto desactivado',
        'success',
        result.deleted
          ? deleting.name
          : 'Ya tiene ventas registradas, así que se conserva en el historial como inactivo.',
      );
      setDeleting(null);
      reload();
    } catch (cause) {
      push(cause instanceof Error ? cause.message : 'No se pudo eliminar el producto.', 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Productos"
        subtitle="Tu catálogo con costo, precio, ganancia y margen. Lo que cambies aquí no altera las ventas ya registradas."
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          >
            <Plus className="size-4" />
            Nuevo producto
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card className="flex items-center gap-3 p-3.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <Package className="size-4" />
          </span>
          <div>
            <p className="num text-lg font-semibold leading-tight text-ink">{activeProducts.length}</p>
            <p className="text-[11.5px] text-muted">Productos activos</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-3.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-positive-soft text-positive">
            <TrendingUp className="size-4" />
          </span>
          <div>
            <p className="num text-lg font-semibold leading-tight text-ink">{formatPct(averageMargin)}</p>
            <p className="text-[11.5px] text-muted">Margen promedio</p>
          </div>
        </Card>
        <Card className="col-span-2 flex items-center gap-3 p-3.5 sm:col-span-1">
          <span className="flex size-9 items-center justify-center rounded-lg bg-canvas text-ink-soft">
            <Tag className="size-4" />
          </span>
          <div>
            <p className="num text-lg font-semibold leading-tight text-ink">{categories.length}</p>
            <p className="text-[11.5px] text-muted">Categorías</p>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-3.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nombre…"
              className="h-10 pl-9"
              aria-label="Buscar producto"
            />
          </div>
          <div className="flex items-center gap-2">
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="h-10 rounded-xl border border-line bg-white px-2.5 text-[12.5px] text-ink-soft focus:border-brand focus:outline-none"
              aria-label="Filtrar por categoría"
            >
              <option value="all">Todas las categorías</option>
              {categories.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowInactive((value) => !value)}
              className={cn(
                'h-10 shrink-0 rounded-xl border px-3 text-[12px] font-medium transition',
                showInactive
                  ? 'border-line bg-white text-ink-soft hover:border-line-strong'
                  : 'border-ink bg-ink text-white',
              )}
            >
              {showInactive ? 'Ocultar inactivos' : 'Solo activos'}
            </button>
          </div>
        </div>

        {loading && products.length === 0 ? (
          <LoadingBlock label="Cargando productos…" />
        ) : error && products.length === 0 ? (
          <EmptyState
            title="No pudimos cargar tus productos"
            description={error}
            action={<Button onClick={reload}>Intentar de nuevo</Button>}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<Package className="size-5" />}
            title={products.length === 0 ? 'Tu catálogo está vacío' : 'Sin resultados'}
            description={
              products.length === 0
                ? 'Agrega tu primer producto: nombre, costo y precio. Con eso ya puedes empezar a cobrar.'
                : 'Prueba con otra búsqueda o cambia el filtro de categoría.'
            }
            action={
              products.length === 0 ? (
                <Button
                  onClick={() => {
                    setEditing(null);
                    setModalOpen(true);
                  }}
                >
                  <Plus className="size-4" />
                  Agregar producto
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line bg-canvas/50 text-[10.5px] uppercase tracking-[0.06em] text-muted">
                    <th className="px-4 py-2.5 font-semibold">Producto</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Costo</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Precio</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Ganancia</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Margen</th>
                    <th className="px-3 py-2.5 text-center font-semibold">Estado</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((product) => (
                    <tr key={product.id} className="table-row-hover border-b border-line/60 last:border-0">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="min-w-0">
                            <p
                              className={cn(
                                'truncate font-medium',
                                product.active ? 'text-ink' : 'text-muted line-through decoration-line-strong',
                              )}
                            >
                              {product.name}
                            </p>
                            <p className="text-[11px] text-muted">{product.category}</p>
                          </div>
                          {product.isDemo ? <Badge tone="warning">Demo</Badge> : null}
                        </div>
                      </td>
                      <td className="num px-3 py-3 text-right text-ink-soft">{formatMoney(product.costCents)}</td>
                      <td className="num px-3 py-3 text-right font-semibold text-ink">{formatMoney(product.priceCents)}</td>
                      <td
                        className={cn(
                          'num px-3 py-3 text-right font-medium',
                          product.profitCents >= 0 ? 'text-positive' : 'text-negative',
                        )}
                      >
                        {formatMoney(product.profitCents)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <span className="num rounded-md bg-canvas px-1.5 py-0.5 text-[12px] font-medium text-ink-soft">
                          {formatPct(product.marginPct)}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex justify-center">
                          <Switch
                            checked={product.active}
                            onChange={() => void toggleActive(product)}
                            label={`Activar o desactivar ${product.name}`}
                          />
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-0.5">
                          <IconButton
                            label={`Editar ${product.name}`}
                            onClick={() => {
                              setEditing(product);
                              setModalOpen(true);
                            }}
                          >
                            <Pencil className="size-4" />
                          </IconButton>
                          <IconButton
                            label={`Eliminar ${product.name}`}
                            onClick={() => setDeleting(product)}
                            className="hover:bg-negative-soft hover:text-negative"
                          >
                            <Trash2 className="size-4" />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-line md:hidden">
              {visible.map((product) => (
                <li key={product.id} className="p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className={cn('truncate text-[13.5px] font-semibold', product.active ? 'text-ink' : 'text-muted')}>
                          {product.name}
                        </p>
                        {product.isDemo ? <Badge tone="warning">Demo</Badge> : null}
                      </div>
                      <p className="text-[11px] text-muted">{product.category}</p>
                    </div>
                    <Switch
                      checked={product.active}
                      onChange={() => void toggleActive(product)}
                      label={`Activar o desactivar ${product.name}`}
                    />
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-lg bg-canvas/70 px-2.5 py-2">
                    <div>
                      <p className="text-[10px] text-muted">Costo</p>
                      <p className="num text-[12.5px] font-medium text-ink-soft">{formatMoney(product.costCents)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted">Precio</p>
                      <p className="num text-[12.5px] font-semibold text-ink">{formatMoney(product.priceCents)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted">Margen</p>
                      <p className="num text-[12.5px] font-medium text-positive">{formatPct(product.marginPct)}</p>
                    </div>
                  </div>
                  <div className="mt-2 flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditing(product);
                        setModalOpen(true);
                      }}
                    >
                      <Pencil className="size-3.5" />
                      Editar
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setDeleting(product)} className="text-negative">
                      <Trash2 className="size-3.5" />
                      Eliminar
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
        <CircleDollarSign className="size-3.5" />
        Los importes se guardan en centavos, así los cálculos de ganancia nunca pierden precisión.
        <ArrowUpRight className="size-3" />
      </p>

      <ProductModal
        open={modalOpen}
        product={editing}
        categories={categories}
        onClose={() => setModalOpen(false)}
        onSaved={reload}
      />

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Eliminar producto"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(null)} disabled={deleteBusy}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={() => void confirmDelete()} loading={deleteBusy}>
              Eliminar
            </Button>
          </>
        }
      >
        <p className="text-[13px] leading-relaxed text-ink-soft">
          ¿Seguro que quieres eliminar <strong className="font-semibold text-ink">{deleting?.name}</strong>?
        </p>
        <p className="mt-2 rounded-lg bg-canvas px-3 py-2 text-[12px] leading-relaxed text-muted">
          Si el producto ya tiene ventas, no se borrará: se marcará como inactivo para conservar el historial
          intacto.
        </p>
      </Modal>
    </div>
  );
}
