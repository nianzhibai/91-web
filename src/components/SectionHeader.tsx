import type { ReactNode } from "react";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";

type Props = {
  title: string;
  extra?: ReactNode;
};

export function SectionHeader({ title, extra }: Props) {
  return (
    <HStack className="section-header" justify="between" align="center" gap={3}>
      <Heading level={2} className="section-header__title">
        {title}
      </Heading>
      {extra && <span className="section-header__extra">{extra}</span>}
    </HStack>
  );
}
