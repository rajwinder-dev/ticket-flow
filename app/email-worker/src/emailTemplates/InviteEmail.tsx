import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Preview,
  Section,
  Tailwind,
  Text,
} from "@react-email/components";

import * as React from "react";
void React;

export interface InviteEmailProps {
  invitedByUsername?: string;
  organization?: string;
  inviteLink?: string;
}

export const InviteEmail = ({
  invitedByUsername = "A team member",
  organization = "your organization",
  inviteLink = "",
}: InviteEmailProps) => (
  <Html>
    <Head />
    <Preview>Join {organization} on TicketFlow</Preview>
    <Tailwind>
      <Body className="bg-gray-50 font-sans">
        <Container className="mx-auto my-10 max-w-[500px] rounded-lg border border-gray-200 bg-white p-10 shadow-sm">
          <Section className="text-center">
            <Text className="mb-2 text-sm font-bold tracking-wider text-[#5F51E8] uppercase">
              TicketFlow
            </Text>
            <Text className="text-xl font-semibold text-gray-900">
              You&apos;ve been invited!
            </Text>
          </Section>
          <Text className="text-base leading-7 text-gray-800">
            <strong>{invitedByUsername}</strong> has invited you to join the{" "}
            <strong>{organization}</strong> team on <strong>TicketFlow</strong>.
          </Text>
          {inviteLink ? (
            <Section className="mt-6 mb-6 text-center">
              <Button
                className="rounded-md bg-[#5F51E8] px-8 py-4 text-center text-sm font-medium text-white no-underline"
                href={inviteLink}
              >
                Join the Team
              </Button>
            </Section>
          ) : null}
          <Text className="text-sm text-gray-500">
            Once you join, you&apos;ll be able to collaborate with the rest of the team immediately.
          </Text>
          <Hr className="my-6 border-gray-200" />
          <Text className="text-center text-xs text-gray-400">TicketFlow</Text>
        </Container>
      </Body>
    </Tailwind>
  </Html>
);

export default InviteEmail;
