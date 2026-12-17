import {
  Body,
  Button,
  Container,
  Head,
  Html,
  Preview,
  Section,
  Tailwind,
  Text,
  Hr,
} from "@react-email/components";
import * as React from "react";
void React;

export interface NewMemberNotificationEmailProps {
  ownerName?: string;
  newMemberName?: string;
  newMemberEmail?: string;
  organizationName?: string;
  manageMembersUrl?: string;
}

export const NewMemberNotificationEmail = ({
  ownerName = "Admin",
  newMemberName = "A new member",
  newMemberEmail = "",
  organizationName = "your organization",
  manageMembersUrl,
}: NewMemberNotificationEmailProps) => {
  const baseUrl = process.env.FRONTEND_URL || process.env.BETTER_AUTH_URL;
  const resolvedManageUrl =
    manageMembersUrl ||
    (baseUrl ? `${baseUrl.replace(/\/$/, "")}/dashboard/members` : undefined);

  return (
    <Html>
      <Head />
      <Preview>
        {newMemberName} just joined {organizationName} on TicketFlow
      </Preview>
      <Tailwind>
        <Body className="bg-gray-50 font-sans">
          <Container className="mx-auto my-10 max-w-[500px] rounded-lg border border-gray-200 bg-white p-10 shadow-sm">
            <Section>
              <Text className="mb-2 text-sm font-bold tracking-wider text-[#5F51E8] uppercase">
                TicketFlow
              </Text>
              <Text className="text-xs font-bold tracking-widest text-indigo-600 uppercase">
                New Team Member
              </Text>
              <Text className="mt-2 text-2xl font-bold text-gray-900">Your team is growing!</Text>
            </Section>

            <Text className="mt-6 text-base leading-7 text-gray-700">Hi {ownerName},</Text>
            <Text className="text-base leading-7 text-gray-700">
              Great news! <strong>{newMemberName}</strong>
              {newMemberEmail ? (
                <>
                  {" "}
                  (<em>{newMemberEmail}</em>)
                </>
              ) : null}{" "}
              has accepted your invitation and is now a member of the{" "}
              <strong>{organizationName}</strong> team.
            </Text>

            {resolvedManageUrl ? (
              <Section className="mt-8 mb-8">
                <Button
                  className="rounded-md bg-[#5F51E8] px-10 py-4 text-center text-sm font-semibold text-white no-underline"
                  href={resolvedManageUrl}
                >
                  Manage Team Members
                </Button>
              </Section>
            ) : null}

            <Hr className="my-6 border-gray-200" />

            <Text className="text-xs text-gray-400">
              You received this because you are an owner of the {organizationName} organization on{" "}
              <strong>TicketFlow</strong>.
            </Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
};

export default NewMemberNotificationEmail;
