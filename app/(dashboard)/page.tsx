import { Container, Flex, Heading, Text, Card } from "@radix-ui/themes";

export default function HomePage() {
  return (
    <Container size="3" p={{ initial: "4", sm: "6" }}>
      <Flex direction="column" gap="4" pt="4">
        <Heading as="h1" size="6">
          Dashboard
        </Heading>
        <Card variant="surface" size="3">
          <Text size="2" color="gray">
            Blank content area ready for your dashboard widgets.
          </Text>
        </Card>
      </Flex>
    </Container>
  );
}

