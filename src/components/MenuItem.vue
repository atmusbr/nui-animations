<script setup>
import { computed, ref } from "vue";
import { theme } from "@stores/theme";
import Right from "@icons/Right";

const props = defineProps({
  title: { type: String, required: true },
  description: { type: String, default: "" },
  icon: { type: String, default: "" },
  // Destacado pela navegação por teclado.
  active: { type: Boolean, default: false },
});
const emit = defineEmits(["select", "hover"]);

const hovered = ref(false);
const highlight = computed(() => props.active || hovered.value);
</script>

<template>
  <div
    class="bg-from/50 rounded-lg py-3 px-4 relative overflow-hidden w-full ring-1 ring-white/5 transition-colors cursor-pointer"
    :class="
      highlight
        ? theme.grayscale
          ? 'bg-white text-from'
          : 'bg-main text-mainText'
        : ''
    "
    @mouseenter="
      hovered = true;
      emit('hover');
    "
    @mouseleave="hovered = false"
    @click="emit('select')"
  >
    <div class="relative flex items-center gap-3">
      <div
        v-if="icon"
        class="flex items-center justify-center size-10 min-w-10 rounded-lg transition-colors"
        :class="
          highlight
            ? theme.grayscale
              ? 'bg-from/20 text-from'
              : 'bg-mainText/10 text-mainText'
            : 'bg-white/5 text-white/70'
        "
      >
        <i :class="['text-xl atm', icon]" />
      </div>
      <div class="flex-1 min-w-0">
        <h1 class="font-semibold truncate">{{ title }}</h1>
        <p
          class="text-sm truncate transition-colors"
          :class="
            highlight
              ? theme.grayscale
                ? 'text-from/50'
                : 'text-mainText/50'
              : 'text-white/50'
          "
        >
          {{ description }}
        </p>
      </div>
      <Right
        class="size-5 min-w-5 transition-colors"
        :class="
          highlight
            ? theme.grayscale
              ? 'text-from'
              : 'text-mainText'
            : 'text-white/50'
        "
      />
    </div>
  </div>
</template>
