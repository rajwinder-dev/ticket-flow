import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Tailwind,
  Text,
} from "@react-email/components";
import * as React from "react";

void React;

export interface WelcomeEmailProps {
  userFirstName?: string;
  dashboardUrl?: string;
}

export const WelcomeEmail = ({
  userFirstName = "there",
  dashboardUrl,
}: WelcomeEmailProps) => {
  const baseUrl = process.env.FRONTEND_URL || process.env.BETTER_AUTH_URL;
  const resolvedDashboardUrl =
    dashboardUrl || (baseUrl ? `${baseUrl.replace(/\/$/, "")}/dashboard` : undefined);

  return (
    <Html>
      <Head />
      <Preview>Welcome to TicketFlow! We&apos;re glad you&apos;re here.</Preview>
      <Tailwind
        config={{
          theme: {
            extend: {
              colors: {
                brand: "#5F51E8",
                offwhite: "#fafafa",
              },
            },
          },
        }}
      >
        <Body className="bg-offwhite font-sans">
          <Container className="mx-auto my-10 max-w-[465px] rounded border border-solid border-gray-200 bg-white p-8">
            <Section className="mt-2 text-center">
              <Text className="m-0 text-sm font-bold tracking-wider text-brand uppercase">
                TicketFlow
              </Text>
            </Section>

            <Text className="mx-0 my-6 p-0 text-center text-[24px] font-normal text-gray-900">
              Welcome to <strong>TicketFlow</strong>
            </Text>

            <Text className="text-[14px] leading-6 text-gray-800">Hello {userFirstName},</Text>

            <Text className="text-[14px] leading-6 text-gray-800">
              We&apos;re excited to have you join us! You&apos;re now ready to streamline your
              support workflow and collaborate with your team on TicketFlow.
            </Text>

            {resolvedDashboardUrl ? (
              <>
                <Section className="mt-8 mb-8 text-center">
                  <Button
                    className="bg-brand rounded px-5 py-3 text-center text-[12px] font-semibold text-white no-underline"
                    href={resolvedDashboardUrl}
                  >
                    Get Started
                  </Button>
                </Section>

                <Text className="text-[14px] leading-6 text-gray-800">
                  or copy and paste this URL into your browser:{" "}
                  <Link href={resolvedDashboardUrl} className="text-brand no-underline">
                    {resolvedDashboardUrl}
                  </Link>
                </Text>
              </>
            ) : null}

            <Hr className="mx-0 my-6 w-full border border-solid border-gray-200" />

            <Text className="text-[12px] leading-6 text-gray-500">
              If you were not expecting this email, you can safely ignore it.
            </Text>
            <Text className="text-center text-xs text-gray-400">TicketFlow</Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
};

export default WelcomeEmail;
