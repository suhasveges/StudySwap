"""Throwaway file to verify git + pull requests work for the team.
Delete after the first successful merge."""
import random

def hello_team(name: str) -> str:
    return f"Hello from {name}! Lucky number: {random.randint(1, 100)}"

if __name__ == "__main__":
    print(hello_team("Suhas"))
