<script setup>
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
} from "vue";
import fetchNui from "@utils/fetchNui";
import registerTheme from "@utils/registerTheme";
import { theme } from "@stores/theme";
import { useNuiEvent } from "@composables/useNuiEvent";
import { useKeyboard } from "@composables/useKeyboard";

const slots = [1, 2, 3, 4, 5, 6, 7, 8, 9];

function getInitialLayout() {
  try {
    return localStorage.getItem("animPanelLayout") === "compact"
      ? "compact"
      : "panel";
  } catch {
    return "panel";
  }
}

const state = reactive({
  active: false,
  animations: [],
  query: "",
  category: null,
  selected: null,
  binds: {},
  flashSlot: null,
  flashKey: 0,
  offset: { x: 0, y: 0 },
  layout: getInitialLayout(),
  locked: true,
});

const isCompact = computed(() => state.layout === "compact");

function toggleLayout() {
  state.layout = isCompact.value ? "panel" : "compact";
  try {
    localStorage.setItem("animPanelLayout", state.layout);
  } catch {
    /* O CEF pode bloquear localStorage; o layout continua funcional em memória. */
  }
  state.offset.x = 0;
  state.offset.y = 0;
  scrollTop.value = 0;
  nextTick(() => {
    resetScroll();
    measureRows();
  });
}

const searchInput = ref(null);
const resultsScroll = ref(null);

const normalize = (value) =>
  (value || "").toString().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const categories = computed(() => {
  const values = new Set();
  for (const animation of state.animations) {
    if (animation.category) values.add(animation.category);
  }
  return Array.from(values).sort((a, b) => a.localeCompare(b));
});

const filteredAnimations = computed(() => {
  const query = normalize(state.query);
  let animations = state.animations;
  if (state.category) {
    animations = animations.filter(
      (animation) => animation.category === state.category,
    );
  }
  if (query) {
    animations = animations.filter((animation) =>
      animation.search.includes(query),
    );
  }
  return animations;
});

const results = computed(() => filteredAnimations.value);
const columns = computed(() => (isCompact.value ? 2 : 3));
const rows = computed(() => {
  const animations = results.value;
  const count = columns.value;
  const grouped = [];
  for (let index = 0; index < animations.length; index += count) {
    grouped.push(animations.slice(index, index + count));
  }
  return grouped;
});

const rowHeight = ref(40);
const scrollTop = ref(0);
const viewportHeight = ref(0);
const startRow = computed(() =>
  Math.max(0, Math.floor(scrollTop.value / rowHeight.value) - 6),
);
const visibleCount = computed(
  () => Math.ceil(viewportHeight.value / rowHeight.value) + 12,
);
const endRow = computed(() =>
  Math.min(rows.value.length, startRow.value + visibleCount.value),
);
const visibleRows = computed(() =>
  rows.value
    .slice(startRow.value, endRow.value)
    .map((row, index) => ({ row, index: startRow.value + index })),
);
const paddingTop = computed(() => startRow.value * rowHeight.value);
const paddingBottom = computed(
  () => (rows.value.length - endRow.value) * rowHeight.value,
);

function updateScroll() {
  if (resultsScroll.value) {
    scrollTop.value = resultsScroll.value.scrollTop;
  }
}

function measureRows() {
  if (resultsScroll.value) {
    viewportHeight.value = resultsScroll.value.clientHeight;
  }
  (function () {
    if (!resultsScroll.value) return;
    const row = resultsScroll.value.querySelector("[data-row]");
    if (!row) return;
    const marginBottom = parseFloat(getComputedStyle(row).marginBottom) || 0;
    rowHeight.value = row.offsetHeight + marginBottom;
  })();
}

function resetScroll() {
  if (resultsScroll.value) resultsScroll.value.scrollTop = 0;
}

function selectCategory(category) {
  state.category = category;
  resetScroll();
}

const slotsByAnimation = computed(() => {
  const result = {};
  for (const slot of slots) {
    const animation = state.binds[slot];
    if (animation) {
      if (!result[animation]) result[animation] = [];
      result[animation].push(slot);
    }
  }
  return result;
});

async function useAnimation(name) {
  await fetchNui("Use", { Name: name }).catch(() => {});
}

async function bindAnimation(slot) {
  if (!state.selected) return;
  const binds = await fetchNui("SetBind", {
    Slot: slot,
    Name: state.selected,
  }).catch(() => null);
  if (binds) {
    state.binds = binds;
    flashSlot(slot);
  }
}

function useSlot(slot) {
  state.selected
    ? bindAnimation(slot)
    : state.binds[slot] && useAnimation(state.binds[slot]);
}

function flashSlot(slot) {
  state.flashSlot = slot;
  state.flashKey++;
}

async function clearBind(slot) {
  if (!state.binds[slot]) return;
  const binds = await fetchNui("SetBind", {
    Slot: slot,
    Name: null,
  }).catch(() => null);
  if (binds) state.binds = binds;
}

let drag = null;

function movePanel(event) {
  if (drag) {
    state.offset.x = drag.offsetX + (event.clientX - drag.x);
    state.offset.y = drag.offsetY + (event.clientY - drag.y);
  }
}

function stopDragging() {
  drag = null;
  window.removeEventListener("mousemove", movePanel);
  window.removeEventListener("mouseup", stopDragging);
}

function startDragging(event) {
  if (
    isCompact.value ||
    event.target.closest("button, input, [data-drag-ignore]")
  ) {
    return;
  }
  event.preventDefault();
  drag = {
    x: event.clientX,
    y: event.clientY,
    offsetX: state.offset.x,
    offsetY: state.offset.y,
  };
  window.addEventListener("mousemove", movePanel);
  window.addEventListener("mouseup", stopDragging);
}

async function close() {
  if (state.active) {
    await fetchNui("Close").catch(() => {});
    state.active = false;
    state.selected = null;
    state.query = "";
    state.category = null;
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
  if (data.Binds) state.binds = data.Binds;
  if (!data.Preload) {
    state.query = "";
    state.category = null;
    state.selected = null;
    state.active = true;
    state.locked = true;
    scrollTop.value = 0;
    nextTick(() => {
      if (searchInput.value) {
        searchInput.value.focus({ preventScroll: true });
      }
      resetScroll();
      measureRows();
    });
  }
});

useNuiEvent("Focus", (payload) => {
  state.locked = !!(payload && payload.Locked);
});

useKeyboard("Escape", () => close());
useKeyboard(" ", function (event) {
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

function toggleCategory(category) {
  selectCategory(state.category === category ? null : category);
}

function selectAnimation(name) {
  state.selected = state.selected === name ? null : name;
}

window.addEventListener("resize", measureRows);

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
    "accept-background": { rgb: true, default: "#3fa466" },
    "accept-letter": { rgb: true, default: "#dcffe9" },
    "reject-background": { rgb: true, default: "#ad4443" },
  });
  fetchNui("Ready").catch(() => {});
});

onBeforeUnmount(() => {
  window.removeEventListener("mousemove", movePanel);
  window.removeEventListener("mouseup", stopDragging);
  window.removeEventListener("resize", measureRows);
});
</script>

<template>
  <div
    :class="[
      'fixed inset-0 flex',
      isCompact ? 'items-stretch justify-start' : 'items-center justify-center',
    ]"
  >
    <Transition :name="isCompact ? 'slide-left' : 'zoom'" appear>
      <div
        v-if="state.active"
        :class="[
          'relative z-10 bg-default overflow-hidden ring-1 ring-white/10 shadow-2xl flex flex-col transform transition-opacity duration-300',
          isCompact
            ? 'w-[24rem] max-w-[92vw] h-full rounded-none p-5'
            : 'w-[44rem] max-w-[92vw] h-[36rem] max-h-[88vh] rounded-2xl p-6',
          state.locked ? '' : 'opacity-60',
        ]"
        :style="
          isCompact
            ? {}
            : {
                '--tw-translate-x': state.offset.x + 'px',
                '--tw-translate-y': state.offset.y + 'px',
              }
        "
        @mousedown="startDragging"
      >
        <div
          class="absolute -top-24 -right-20 w-[24rem] h-[24rem] z-0 pointer-events-none opacity-30 overflow-hidden rounded-2xl"
        >
          <div
            :class="[
              'size-full',
              theme.grayscale
                ? 'bg-shadow-circle-grayscale'
                : 'bg-shadow-circle',
            ]"
          />
        </div>

        <div
          v-if="!state.locked"
          class="absolute inset-x-0 top-0 z-20 flex justify-center pt-2 pointer-events-none"
        >
          <span
            class="px-3 py-1 rounded-full bg-main text-mainText text-[.68rem] font-bold shadow-lg"
          >
            Pressione ESPAÇO para travar a tela
          </span>
        </div>

        <div class="relative z-10 flex flex-col h-full min-h-0">
          <div class="flex items-start justify-between gap-4 mb-4 shrink-0">
            <div>
              <h1 class="text-[1.15rem] font-bold tracking-tight">
                Animações
              </h1>
              <p class="text-[0.78rem] text-white/55">
                Busque, use e vincule animações às teclas do
                <b class="text-main">NUMPAD</b>.
                <b class="text-main">ESPAÇO</b> destrava a tela para andar.
              </p>
            </div>
            <div class="shrink-0 flex items-center gap-[.4rem]">
              <button
                type="button"
                class="size-7 rounded-md bg-white/[.06] hover:bg-white/[.12] text-white/60 hover:text-white transition-colors flex items-center justify-center text-sm"
                :title="
                  isCompact
                    ? 'Painel central'
                    : 'Painel compacto (lateral esquerda)'
                "
                @click="toggleLayout"
              >
                {{ isCompact ? "❐" : "◧" }}
              </button>
              <button
                type="button"
                class="size-7 rounded-md bg-white/[.06] hover:bg-white/[.12] text-white/60 hover:text-white transition-colors flex items-center justify-center text-sm"
                @click="close"
              >
                ✕
              </button>
            </div>
          </div>

          <div class="shrink-0 mb-4">
            <div class="grid grid-cols-9 gap-[.4rem]">
              <div v-for="slot in slots" :key="slot">
                <div
                  :key="state.flashKey + '-' + slot"
                  :class="[
                    'relative rounded-md ring-1 p-[.4rem] h-[3.4rem] flex flex-col items-center justify-center gap-[.15rem] cursor-pointer transition-all',
                    state.binds[slot]
                      ? 'bg-white/[.06] ring-white/[.1]'
                      : 'bg-white/[.02] ring-white/[.05]',
                    state.selected
                      ? 'ring-main hover:bg-main/10'
                      : 'hover:bg-white/[.08]',
                    state.flashSlot === slot ? 'animate-flash-good' : '',
                  ]"
                  :title="state.binds[slot] || 'Vazio'"
                  data-drag-ignore
                  @click="useSlot(slot)"
                >
                  <button
                    v-if="state.binds[slot]"
                    type="button"
                    class="absolute -top-1 -right-1 size-3.5 rounded-full bg-reject text-white text-[.55rem] leading-none flex items-center justify-center"
                    @click.stop="clearBind(slot)"
                  >
                    ✕
                  </button>
                  <span class="text-[.62rem] font-bold text-white/40">
                    {{ slot }}
                  </span>
                  <span
                    :class="[
                      'text-[.58rem] text-center leading-tight truncate w-full',
                      state.binds[slot] ? 'text-white/85' : 'text-white/25',
                    ]"
                  >
                    {{ state.binds[slot] || "Vazio" }}
                  </span>
                </div>
              </div>
            </div>
            <p class="mt-[.4rem] text-[.68rem] text-white/40 text-center">
              <template v-if="state.selected">
                Selecionado:
                <b class="text-main">{{ state.selected }}</b>
                — clique em um slot para vincular.
              </template>
              <template v-else>
                Clique em uma animação da lista para selecionar e vincular a um
                slot.
              </template>
            </p>
          </div>

          <div class="shrink-0 flex flex-wrap gap-[.35rem] mb-3">
            <button
              type="button"
              :class="[
                'px-2.5 py-1 rounded-full text-[.68rem] font-semibold transition-colors',
                state.category
                  ? 'bg-white/[.06] text-white/50 hover:bg-white/[.12] hover:text-white/80'
                  : 'bg-main text-mainText',
              ]"
              @click="selectCategory(null)"
            >
              Todas
            </button>
            <button
              v-for="category in categories"
              :key="category"
              type="button"
              :class="[
                'px-2.5 py-1 rounded-full text-[.68rem] font-semibold transition-colors',
                state.category === category
                  ? 'bg-main text-mainText'
                  : 'bg-white/[.06] text-white/50 hover:bg-white/[.12] hover:text-white/80',
              ]"
              @click="toggleCategory(category)"
            >
              {{ category }}
            </button>
          </div>

          <input
            ref="searchInput"
            v-model="state.query"
            type="text"
            :placeholder="`Buscar entre ${state.animations.length} animações...`"
            class="shrink-0 w-full mb-3 px-3 py-2 rounded-md bg-white/[.06] ring-1 ring-white/[.08] focus:ring-main outline-none text-[.82rem] placeholder:text-white/30 transition-colors"
          />

          <div
            ref="resultsScroll"
            class="flex-1 overflow-y-auto scrollbar-hide min-h-0"
            @scroll="updateScroll"
          >
            <p
              v-if="results.length === 0"
              class="text-center text-[.75rem] text-white/30 pt-8"
            >
              Nenhuma animação encontrada.
            </p>
            <div
              v-else
              :style="{
                paddingTop: paddingTop + 'px',
                paddingBottom: paddingBottom + 'px',
              }"
            >
              <div
                v-for="visibleRow in visibleRows"
                :key="visibleRow.index"
                data-row
                :class="[
                  'grid gap-[.5rem] mb-[.5rem]',
                  isCompact ? 'grid-cols-2' : 'grid-cols-3',
                ]"
              >
                <div
                  v-for="animation in visibleRow.row"
                  :key="animation.name"
                  :class="[
                    'flex items-center gap-2 px-2.5 py-2 rounded-md bg-white/[.03] ring-1 transition-colors cursor-pointer min-w-0',
                    state.selected === animation.name
                      ? 'ring-main bg-main/10'
                      : 'ring-white/[.05] hover:bg-white/[.06]',
                  ]"
                  data-drag-ignore
                  @click="selectAnimation(animation.name)"
                >
                  <div class="flex-1 min-w-0">
                    <p class="text-[.75rem] truncate">{{ animation.name }}</p>
                    <p class="text-[.6rem] text-white/40 truncate">
                      {{ animation.category || "Sem categoria" }}
                      <span
                        v-if="slotsByAnimation[animation.name]"
                        class="text-main"
                      >
                        · NUMPAD
                        {{ slotsByAnimation[animation.name].join(", ") }}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    class="shrink-0 px-2.5 py-1 rounded bg-accept text-acceptText text-[.68rem] font-bold hover:bg-accept/80 active:scale-95 transition-[background-color,transform]"
                    @click.stop="useAnimation(animation.name)"
                  >
                    Usar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>
