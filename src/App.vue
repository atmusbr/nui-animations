<script setup>
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from "vue";
import fetchNui from "@utils/fetchNui";
import registerTheme from "@utils/registerTheme";
import { theme } from "@stores/theme";
import { useNuiEvent } from "@composables/useNuiEvent";
import { useKeyHandler } from "@composables/useKeyHandler";
import { vTooltip } from "@directives/tooltip";
import AnimationItem from "@components/AnimationItem";
import MenuItem from "@components/MenuItem";
import VirtualList from "@components/VirtualList";
import Left from "@icons/Left";
import Search from "@icons/Search";
import Scribble from "@icons/Scribble";

// Chaves especiais de navegação (não colidem com nomes reais de categoria).
const ALL_KEY = "__all__";
const NONE_KEY = "__none__";

// Ícone por categoria — categorias reais vêm do server, então cai num
// ícone genérico quando o nome não bate com nenhum mapeado.
const CATEGORY_ICONS = {
  Social: "atm-user-02",
  Danças: "atm-audio-wave-01",
  Dança: "atm-audio-wave-01",
  Posturas: "atm-dumbbell-02",
  Postura: "atm-dumbbell-02",
  Objetos: "atm-delivery-box-02",
  Objeto: "atm-delivery-box-02",
};
const DEFAULT_ICON = "atm-mask-theater-01";
const iconFor = (category) => CATEGORY_ICONS[category] || DEFAULT_ICON;

const state = reactive({
  active: false,
  animations: [],
  query: "",
  view: null, // null = raiz (categorias) | ALL_KEY | NONE_KEY | nome da categoria
  locked: true,
});

const searchInput = ref(null);
const listRef = ref(null);
const activeIndex = ref(-1);
const isRoot = computed(() => state.view === null);
const panelKey = computed(() => state.view || "root");

const normalize = (value) =>
  (value || "").toString().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const categories = computed(() => {
  const values = new Set();
  for (const animation of state.animations) {
    if (animation.category) values.add(animation.category);
  }
  return Array.from(values).sort((a, b) => a.localeCompare(b));
});

// Itens de nível raiz: "Todas", cada categoria e "Sem categoria" (se houver).
const rootItems = computed(() => {
  const items = [
    {
      key: ALL_KEY,
      title: "Todas as animações",
      description: `${state.animations.length} animações`,
      icon: "atm-menu-square",
    },
  ];
  for (const category of categories.value) {
    const count = state.animations.filter(
      (animation) => animation.category === category,
    ).length;
    items.push({
      key: category,
      title: category,
      description: `${count} animações`,
      icon: iconFor(category),
    });
  }
  const noneCount = state.animations.filter(
    (animation) => !animation.category,
  ).length;
  if (noneCount > 0) {
    items.push({
      key: NONE_KEY,
      title: "Sem categoria",
      description: `${noneCount} animações`,
      icon: DEFAULT_ICON,
    });
  }
  return items;
});

// Animações do submenu aberto (antes da busca).
const currentAnimations = computed(() => {
  if (state.view === ALL_KEY) return state.animations;
  if (state.view === NONE_KEY) {
    return state.animations.filter((animation) => !animation.category);
  }
  return state.animations.filter(
    (animation) => animation.category === state.view,
  );
});

const viewTitle = computed(() => {
  if (state.view === ALL_KEY) return "Todas as animações";
  if (state.view === NONE_KEY) return "Sem categoria";
  return state.view || "";
});

const results = computed(() => {
  const query = normalize(state.query);
  if (isRoot.value) {
    if (!query) return rootItems.value;
    return rootItems.value.filter((item) =>
      normalize(item.title).includes(query),
    );
  }
  if (!query) return currentAnimations.value;
  return currentAnimations.value.filter((animation) =>
    animation.search.includes(query),
  );
});

const searchPlaceholder = computed(() =>
  isRoot.value
    ? `Buscar entre ${rootItems.value.length} categorias...`
    : `Buscar entre ${currentAnimations.value.length} animações...`,
);

const emptyText = computed(() =>
  isRoot.value ? "Nenhuma categoria encontrada." : "Nenhuma animação encontrada.",
);

function openView(key) {
  state.view = key;
  state.query = "";
}

function goBack() {
  state.view = null;
  state.query = "";
}

async function useAnimation(name) {
  await fetchNui("Use", { Name: name }).catch(() => {});
}

// Lista mudou (navegação/busca): zera o destaque do teclado.
watch(results, () => {
  activeIndex.value = -1;
});

// Move o destaque entre os itens (com wrap) e rola até ele.
function move(direction) {
  const list = results.value;
  if (!list.length) return;
  const next = (activeIndex.value + direction + list.length) % list.length;
  activeIndex.value = next;
  nextTick(() => listRef.value?.scrollToIndex(activeIndex.value));
}

// Ativa o item destacado: mesma ação do clique (abrir categoria ou usar).
function activate(index) {
  const item = results.value[index];
  if (!item) return;
  if (isRoot.value) {
    openView(item.key);
  } else {
    useAnimation(item.name);
  }
}

const inInput = () =>
  typeof document !== "undefined" &&
  document.activeElement &&
  document.activeElement.tagName === "INPUT";

async function close() {
  if (state.active) {
    await fetchNui("Close").catch(() => {});
    state.active = false;
    state.query = "";
    state.view = null;
    state.locked = true;
  }
}

const prepareAnimations = (animations) =>
  Object.entries(animations || {})
    .map(([name, animation]) => {
      const category = (
        animation && animation.Category ? animation.Category : ""
      ).trim();
      return {
        name,
        category,
        search: normalize(`${name} ${category}`),
      };
    })
    .sort((a, b) =>
      a.name.localeCompare(b.name, undefined, {
        numeric: true,
        sensitivity: "base",
      }),
    );

useNuiEvent("Open", (payload) => {
  const data = payload || {};
  if (data.Animations) {
    state.animations = prepareAnimations(data.Animations);
  }
  if (!data.Preload) {
    state.query = "";
    state.view = null;
    state.active = true;
    state.locked = true;
    nextTick(() => {
      searchInput.value?.focus({ preventScroll: true });
    });
  }
});

useNuiEvent("Focus", (payload) => {
  state.locked = !!(payload && payload.Locked);
});

useKeyHandler("Escape", () => close());
useKeyHandler(" ", function (event) {
  if (!state.active || !state.locked) return;
  const target = event.target;
  if (!(target && target.closest && target.closest("input, textarea"))) {
    event.preventDefault();
    if (document.activeElement && document.activeElement.blur) {
      document.activeElement.blur();
    }
    fetchNui("ToggleFocus").catch(() => {});
  }
});

// Navegação por teclado (igual ao dynamic).
useKeyHandler("ArrowDown", (event) => {
  if (!state.active) return;
  event.preventDefault();
  move(1);
});
useKeyHandler("ArrowUp", (event) => {
  if (!state.active) return;
  event.preventDefault();
  move(-1);
});
useKeyHandler("Enter", (event) => {
  if (!state.active) return;
  event.preventDefault();
  activate(activeIndex.value);
});
useKeyHandler("ArrowLeft", (event) => {
  if (!state.active || inInput() || isRoot.value) return;
  event.preventDefault();
  goBack();
});
useKeyHandler("Backspace", (event) => {
  if (!state.active || inInput() || isRoot.value) return;
  event.preventDefault();
  goBack();
});

// Digitou um caractere sem estar num input? Manda o foco pro campo de busca
// (o próprio caractere já entra no input).
const focusSearchOnType = (event) => {
  if (!state.active || inInput()) return;
  if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) {
    return;
  }
  searchInput.value?.focus();
};
onMounted(() => window.addEventListener("keydown", focusSearchOnType));
onBeforeUnmount(() => window.removeEventListener("keydown", focusSearchOnType));

onMounted(() => {
  registerTheme({
    main: {
      rgb: true,
      fromTo: true,
      hover: true,
      grayscaleCheck: true,
      default: "#5865f2",
    },
    mainText: { rgb: true, default: "#ffffff" },
    shadow: { variable: "shadow", default: true },
  });
  fetchNui("Ready").catch(() => {});
});
</script>

<template>
  <div class="size-full flex items-center justify-center">
    <Transition name="fade">
      <div
        v-if="state.active && theme.shadow"
        class="absolute z-0 top-0 left-0 size-full bg-default pointer-events-none"
      >
        <div class="opacity-50">
          <Scribble
            class="absolute -top-[25rem] -left-[17.5rem] w-[50rem] h-[50rem] opacity-5"
            :class="theme.grayscale ? 'text-white' : 'text-main'"
          />
          <div
            class="absolute -top-[34.5rem] -left-[30rem] w-[60rem] h-[60rem] opacity-40"
            :class="
              theme.grayscale
                ? 'bg-shadow-circle-grayscale'
                : 'bg-shadow-circle'
            "
          ></div>
          <Scribble
            class="absolute -top-[29.5rem] -left-[25rem] w-[50rem] h-[50rem]"
            :class="theme.grayscale ? 'text-white opacity-50' : 'text-main'"
          />
          <div
            class="absolute -top-[17.5rem] -left-[15.5rem] w-[60rem] h-[60rem] opacity-20"
            :class="
              theme.grayscale
                ? 'bg-shadow-circle-grayscale'
                : 'bg-shadow-circle'
            "
          ></div>
        </div>
      </div>
    </Transition>

    <Transition name="fade-left" appear>
      <div
        v-if="state.active"
        :key="panelKey"
        class="absolute top-10 left-10 z-50 w-96 flex flex-col gap-3 max-h-[calc(100%-5rem)] overflow-hidden"
      >
        <div class="flex items-center gap-4 shrink-0">
          <button
            v-tooltip="isRoot ? 'Fechar' : 'Voltar'"
            class="shrink-0 w-10 h-10 min-w-10 min-h-10 max-w-10 max-h-10 flex items-center justify-center text-sm font-semibold text-white/50 transition-colors rounded-md bg-from/50"
            :class="
              theme.grayscale
                ? 'hover:bg-white hover:text-from'
                : 'hover:bg-main hover:text-mainText'
            "
            @click="isRoot ? close() : goBack()"
          >
            <Left
              v-if="!isRoot"
              class="w-5 h-5 min-w-5 min-h-5 max-w-5 max-h-5"
            />
            <template v-else>✕</template>
          </button>
          <div class="flex-1 pr-1 leading-none min-w-0">
            <p class="text-xs font-medium text-white/50">
              {{ isRoot ? "Busque e use suas animações" : "Você está em:" }}
            </p>
            <h1 class="text-lg font-extrabold leading-tight truncate">
              {{ isRoot ? "Animações" : viewTitle }}
            </h1>
          </div>
        </div>

        <div v-if="!state.locked" class="shrink-0 flex justify-center">
          <span
            class="px-3 py-1 rounded-full bg-main text-mainText text-xs font-bold shadow-lg"
          >
            Pressione ESPAÇO para travar a tela
          </span>
        </div>

        <div class="shrink-0 relative">
          <Search
            class="size-5 absolute top-1/2 right-4 -translate-y-1/2 pointer-events-none text-white/50"
          />
          <input
            ref="searchInput"
            v-model="state.query"
            type="text"
            :placeholder="searchPlaceholder"
            class="w-full rounded-lg bg-from/50 ring-1 ring-white/5 py-3 pl-4 pr-12 text-sm placeholder:text-white/50 transition"
            :class="theme.grayscale ? 'focus:ring-white' : 'focus:ring-main'"
          />
        </div>

        <p v-if="results.length === 0" class="text-center text-sm text-white/30 pt-8">
          {{ emptyText }}
        </p>
        <VirtualList
          v-else-if="isRoot"
          ref="listRef"
          :items="results"
          class="flex-1 scrollbar-hide pr-1"
          v-slot="{ item, index }"
        >
          <MenuItem
            :title="item.title"
            :description="item.description"
            :icon="item.icon"
            :active="index === activeIndex"
            @hover="activeIndex = -1"
            @select="openView(item.key)"
          />
        </VirtualList>
        <VirtualList
          v-else
          ref="listRef"
          :items="results"
          class="flex-1 scrollbar-hide pr-1"
          v-slot="{ item, index }"
        >
          <AnimationItem
            :name="item.name"
            :category="item.category"
            :icon="iconFor(item.category)"
            :active="index === activeIndex"
            @hover="activeIndex = -1"
            @use="useAnimation(item.name)"
          />
        </VirtualList>
      </div>
    </Transition>
  </div>
</template>
