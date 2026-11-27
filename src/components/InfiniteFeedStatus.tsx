import { HStack } from "@astryxdesign/core/HStack";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";

export function InfiniteFeedStatus() {
  return (
    <HStack
      className="listing-infinite-status"
      gap={2}
      align="center"
      justify="center"
      role="status"
      aria-live="polite"
    >
      <Spinner size="sm" shade="subtle" aria-hidden="true" />
      <Text type="supporting" color="secondary">
        正在加载更多
      </Text>
    </HStack>
  );
}
