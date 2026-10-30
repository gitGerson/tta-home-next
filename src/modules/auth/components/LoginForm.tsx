"use client";

import { useActionState, useState } from "react";
import Image from "next/image";
import {
  Box,
  Button,
  Callout,
  Checkbox,
  Flex,
  Grid,
  Heading,
  IconButton,
  Text,
  TextField,
} from "@radix-ui/themes";
import { AlertCircle, ChevronDown, ChevronUp, Eye, EyeOff, Loader2 } from "lucide-react";
import { loginAction } from "@/modules/auth/actions";
import type { ActionResponse } from "@/modules/auth/types";
import "./login.css";

const initialState: ActionResponse = {
  success: false,
};

const releaseNotes = [
  {
    version: "1.0",
    title: "Version 1.0.0 - Foundation Release",
    description:
      "Version 1.0.0 establishes the foundational baseline for Tong Tji Customer relationship Management (CRM), including LDAP authentication, Qontak Room Interaction webhook registration, single-reply room_created deduplication, MySQL + Prisma persistence, and Redis/WebSocket real-time synchronization.",
    delay: "0s",
  },
];

interface LoginFormProps {
  callbackUrl?: string;
}

export default function LoginForm({ callbackUrl }: LoginFormProps) {
  const [state, formAction, isPending] = useActionState(loginAction, initialState);
  const [showPassword, setShowPassword] = useState(false);
  const [showReleaseNotes, setShowReleaseNotes] = useState(false);

  return (
    <>
      {/* Animated Tea Parallax Background */}
      <div className="tea-parallax-bg" aria-hidden="true">
        <div className="parallax-layer">
          <div className="tea-leaves tea-leaf-1" />
          <div className="tea-leaves tea-leaf-2" />
          <div className="tea-leaves tea-leaf-3" />
        </div>
        <div className="parallax-layer">
          <div className="steam-effect steam-1" />
          <div className="steam-effect steam-2" />
          <div className="steam-effect steam-3" />
        </div>
      </div>

      <Grid
        columns={{ initial: "1", md: "12" }}
        style={{ minHeight: "100vh", position: "relative", zIndex: 10 }}
      >
        {/* Left Section: Branding & Collapsible Release Notes */}
        <Flex
          gridColumn={{ initial: "1", md: "span 7", lg: "span 8" }}
          align="center"
          p={{ initial: "6", md: "8", lg: "9" }}
          className="left-section"
          style={{ minHeight: "100vh" }}
        >
          <Box width="100%">
            <Heading as="h1" mb="4" className="tea-title">
              <span className="block whitespace-nowrap">Tong Tji</span>
              <span className="block whitespace-nowrap">Customer Relationship Management (CRM)</span>
            </Heading>

            <Box mb="4">
              <Button
                type="button"
                onClick={() => setShowReleaseNotes(!showReleaseNotes)}
                className="btn-release-notes"
                aria-expanded={showReleaseNotes}
              >
                <span>Version Release Notes &amp; Updates</span>
                {showReleaseNotes ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </Button>
            </Box>

            {showReleaseNotes && (
              <Box mt="4" className="tea-features">
                {releaseNotes.map((note) => (
                  <div
                    key={note.version}
                    className="feature-item"
                    style={{ animationDelay: note.delay }}
                  >
                    <div className="feature-icon">{note.version}</div>
                    <div className="feature-content">
                      <h5>{note.title}</h5>
                      <p>{note.description}</p>
                    </div>
                  </div>
                ))}
              </Box>
            )}
          </Box>
        </Flex>

        {/* Right Section: Sign In Form */}
        <Flex
          gridColumn={{ initial: "1", md: "span 5", lg: "span 4" }}
          align="center"
          justify="center"
          p={{ initial: "6", sm: "7", md: "8" }}
          className="right-section"
          style={{ minHeight: "100vh" }}
        >
          <Box width="100%" maxWidth="384px">
            {/* Logos */}
            {/* <Flex justify="center" mb="3">
              <Image
                src="/assets/logo.png"
                alt="Tong Tji Logo"
                width={130}
                height={54}
                style={{ objectFit: "contain" }}
                priority
              />
            </Flex> */}

            <Flex justify="center" mb="6">
              <Image
                src="/assets/logo-2.png"
                alt="Tong Tji CRM Logo"
                width={130}
                height={60}
                style={{ objectFit: "contain" }}
                priority
              />
            </Flex>

            {/* Header */}
            <Flex direction="column" align="center" gap="1" mb="5">
              <Heading as="h2" size="6" style={{ color: "#1f2937" }}>
                Welcome Back!
              </Heading>
              <Text size="2" style={{ color: "#6b7280" }} align="center">
                Please sign-in with your LDAP account
              </Text>
            </Flex>

            {/* Accessible Error Alert */}
            {state?.message && !state.success && (
              <Callout.Root color="red" role="alert" mb="4" size="1">
                <Callout.Icon>
                  <AlertCircle size={16} />
                </Callout.Icon>
                <Callout.Text>{state.message}</Callout.Text>
              </Callout.Root>
            )}

            {/* Form */}
            <form action={formAction}>
              {callbackUrl && <input type="hidden" name="callbackUrl" value={callbackUrl} />}
              <Flex direction="column" gap="4">
                <Flex direction="column" gap="1">
                  <Text
                    as="label"
                    htmlFor="username"
                    size="2"
                    weight="medium"
                    style={{ color: "#374151" }}
                  >
                    Username
                  </Text>
                  <TextField.Root
                    id="username"
                    name="username"
                    type="text"
                    size="3"
                    required
                    autoFocus
                    autoComplete="username"
                    placeholder="Enter your username"
                    className="flat-input-root"
                  />
                  {state?.errors?.username && (
                    <Text size="1" color="red">
                      {state.errors.username[0]}
                    </Text>
                  )}
                </Flex>

                <Flex direction="column" gap="1">
                  <Text
                    as="label"
                    htmlFor="password"
                    size="2"
                    weight="medium"
                    style={{ color: "#374151" }}
                  >
                    Password
                  </Text>
                  <TextField.Root
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    size="3"
                    required
                    autoComplete="current-password"
                    placeholder="••••••••••••"
                    className="flat-input-root"
                  >
                    <TextField.Slot side="right">
                      <IconButton
                        type="button"
                        size="1"
                        variant="ghost"
                        color="gray"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </IconButton>
                    </TextField.Slot>
                  </TextField.Root>
                  {state?.errors?.password && (
                    <Text size="1" color="red">
                      {state.errors.password[0]}
                    </Text>
                  )}
                </Flex>

                <Box pt="1">
                  <Text
                    as="label"
                    htmlFor="remember"
                    size="2"
                    style={{ color: "#4b5563", cursor: "pointer", userSelect: "none" }}
                  >
                    <Flex display="inline-flex" align="center" gap="2">
                      <Checkbox id="remember" name="remember" color="lime" />
                      <span>Remember Me</span>
                    </Flex>
                  </Text>
                </Box>

                <Box pt="2">
                  <Button
                    type="submit"
                    size="3"
                    disabled={isPending}
                    className="btn-flat-primary"
                  >
                    {isPending ? (
                      <Flex align="center" gap="2">
                        <Loader2 size={16} />
                        <span>LOGGING IN...</span>
                      </Flex>
                    ) : (
                      <span>LOGIN</span>
                    )}
                  </Button>
                </Box>
              </Flex>
            </form>
          </Box>
        </Flex>
      </Grid>
    </>
  );
}

