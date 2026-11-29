<template>
  <view class="recommend-card">
    <view class="card-accent" />
    <view class="card-body">
      <text class="eyebrow">{{ label }}</text>
      <text class="card-recipe-name" :class="titleClass">{{ name }}</text>
      <view v-if="tags?.length" class="tags">
        <text v-for="tag in tags" :key="tag" class="tag">{{ tag }}</text>
      </view>
      <button class="primary-button" @tap="emit('open')">看食材和做法</button>
      <text v-if="description || descriptionLabel" class="reason">
        <text v-if="descriptionLabel" class="reason-strong">{{ descriptionLabel }}</text>
        {{ description }}
      </text>
      <text v-if="explanation" class="ai-explanation">{{ explanation }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
defineProps<{
  label: string
  name: string
  titleClass?: string
  tags?: string[]
  description?: string
  descriptionLabel?: string
  explanation?: string
}>()

const emit = defineEmits<{ (event: 'open'): void }>()
</script>

<style scoped>
.recommend-card {
  overflow: hidden;
  background: #fffef9;
  border-radius: 36rpx;
  box-shadow: 0 18rpx 55rpx rgba(18, 61, 53, .09);
}
.card-accent { height: 180rpx; background: linear-gradient(135deg, #d6a44a, #8f2e24); }
.card-body { padding: 30rpx; }
.eyebrow { display: block; color: #66766f; font-size: 24rpx; }
.card-recipe-name { display: block; margin: 10rpx 0 18rpx; font-family: serif; font-size: 52rpx; font-weight: 700; }
.tags { display: flex; flex-wrap: wrap; gap: 10rpx; margin-bottom: 26rpx; }
.tag { padding: 8rpx 14rpx; color: #705321; background: #f5e8c8; border-radius: 12rpx; font-size: 22rpx; }
.primary-button { color: #fff; background: #123d35; border-radius: 22rpx; font-size: 28rpx; font-weight: 800; }
.reason { display: block; margin-top: 22rpx; color: #66766f; font-size: 23rpx; line-height: 1.7; }
.reason-strong { margin-right: 8rpx; color: #142b26; font-weight: 700; }
.ai-explanation { display: block; margin-top: 14rpx; color: #42534c; font-size: 22rpx; line-height: 1.6; }
</style>
